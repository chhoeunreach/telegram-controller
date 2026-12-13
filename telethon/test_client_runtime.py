import asyncio
import tempfile
import unittest
from datetime import datetime, timezone
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import AsyncMock, Mock

from telethon import types
from client_runtime import AccountRuntime, MAX_MEDIA
from account_profile import read_profile


async def items(values):
    for value in values:
        yield value


class RuntimeTests(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.transport = SimpleNamespace(post=AsyncMock(return_value={'command': None}), close=AsyncMock())
        self.client = SimpleNamespace(connect=AsyncMock(), disconnect=AsyncMock(), is_user_authorized=AsyncMock(return_value=True),
                                      get_input_entity=AsyncMock(return_value='peer'), send_message=AsyncMock(), send_file=AsyncMock(), add_event_handler=Mock(), download_profile_photo=AsyncMock(return_value=None))
        self.runtime = AccountRuntime(1, 12345, 'a' * 32, self.temp.name, 'secret', transport=self.transport,
                                      media_dir=self.temp.name + '/media', client_factory=lambda *args, **kwargs: self.client)
        self.runtime.client = self.client

    async def asyncTearDown(self):
        await self.runtime.stop()
        self.temp.cleanup()

    def message(self, id=10, text='Hello', file=None):
        return SimpleNamespace(id=id, raw_text=text, date=datetime.now(timezone.utc), edit_date=None, out=False,
                               file=file, photo=False, get_sender=AsyncMock(return_value=types.User(id=5, first_name='Alice')),
                               download_media=AsyncMock())

    def posted_events(self):
        return [call.args[1] for call in self.transport.post.await_args_list if call.args[0] == '/events']

    async def test_group_and_read_only_channel_metadata(self):
        group = types.Chat(id=5, title='Sales group', photo=types.ChatPhotoEmpty(), participants_count=2, date=datetime.now(timezone.utc), version=1)
        await self.runtime.dialog(group)
        channel = types.Channel(id=6, title='News', photo=types.ChatPhotoEmpty(), date=datetime.now(timezone.utc), broadcast=True)
        await self.runtime.dialog(channel)
        events = self.posted_events()
        self.assertEqual(events[0]['peer_type'], 'group')
        self.assertEqual(events[1]['peer_type'], 'channel')
        self.assertTrue(events[1]['read_only'])

    async def test_contact_and_dialog_sync_imports_history(self):
        user = types.User(id=5, first_name='Alice', username='alice', phone='85512345')
        self.client.__call__ = AsyncMock(return_value=SimpleNamespace(users=[user]))
        class CallableClient:
            async def __call__(inner, request):
                return SimpleNamespace(users=[user])
            async def get_me(inner):
                return user
            def iter_dialogs(inner, limit):
                return items([SimpleNamespace(entity=user)])
        self.runtime.client = CallableClient()
        self.runtime.history = AsyncMock()
        await self.runtime.sync()
        self.assertEqual(next(event for event in self.posted_events() if event['type'] == 'contacts')['contacts'][0]['name'], 'Alice')
        self.runtime.history.assert_awaited_once_with('5', limit=20)
        self.assertEqual(self.runtime.progress, 1)
        self.assertIsNotNone(self.runtime.last_sync)
        self.runtime.client = self.client

    async def test_paged_history_uses_offset_and_marks_completion(self):
        self.client.iter_messages = Mock(return_value=items([self.message(2), self.message(1)]))
        await self.runtime.history('-100123', before=3, limit=100)
        self.client.iter_messages.assert_called_once_with(-100123, limit=100, offset_id=3)
        self.assertEqual([event['message_id'] for event in self.posted_events() if event['type'] == 'message'], [2, 1])
        self.assertTrue(self.posted_events()[-1]['history_complete'])

    async def test_media_download_is_private_and_reused(self):
        message = self.message(file=SimpleNamespace(size=10, name='notes.txt', mime_type='text/plain'))
        async def download(file, progress_callback):
            file.write(b'Hello file')
            progress_callback(10, 10)
            return file
        message.download_media.side_effect = download
        await self.runtime.snapshot(message, '5')
        await self.runtime.snapshot(message, '5')
        message.download_media.assert_awaited_once()
        event = self.posted_events()[0]
        self.assertTrue(event['media_path'].startswith('account_1/'))
        self.assertEqual(event['media_state'], 'available')
        self.assertTrue((self.runtime.media_dir / event['media_path']).is_file())

    async def test_large_media_is_not_downloaded(self):
        message = self.message(file=SimpleNamespace(size=MAX_MEDIA + 1, name='big.mp4', mime_type='video/mp4'))
        await self.runtime.snapshot(message, '5')
        message.download_media.assert_not_awaited()
        self.assertEqual(self.posted_events()[0]['media_state'], 'too_large')

    async def test_editing_an_attachment_does_not_reuse_the_old_file(self):
        message = self.message(file=SimpleNamespace(size=10, name='notes.txt', mime_type='text/plain'))
        async def download(file, progress_callback):
            file.write(b'content')
            return file
        message.download_media.side_effect = download
        message.document = SimpleNamespace(id=1)
        await self.runtime.snapshot(message, '5')
        message.document = SimpleNamespace(id=2)
        await self.runtime.snapshot(message, '5')
        self.assertEqual(message.download_media.await_count, 2)
        self.assertNotEqual(self.posted_events()[0]['media_path'], self.posted_events()[1]['media_path'])

    async def test_media_cannot_be_sent_from_another_account_or_outside_root(self):
        root = self.runtime.media_dir
        (root / 'account_2').mkdir(parents=True)
        (root / 'account_2/a.bin').write_bytes(b'other account')
        with self.assertRaises(ValueError):
            self.runtime.media_file('account_2/a.bin')
        with self.assertRaises(ValueError):
            self.runtime.media_file('../../outside.bin')

    async def test_text_delivery_snapshots_message_and_confirms_completion(self):
        message = self.message()
        self.client.send_message.return_value = message
        await self.runtime.command({'id': 1, 'kind': 'send_message', 'peer_id': '5', 'body': '**literal text**', 'payload': {}})
        self.client.send_message.assert_awaited_once_with('peer', '**literal text**', parse_mode=None)
        self.transport.post.assert_any_await('/commands/1', {'status': 'sent', 'telegram_message_id': '10'}, retries=3)

    async def test_uncertain_delivery_is_not_automatically_retried(self):
        self.client.send_message.side_effect = OSError('Network interrupted')
        await self.runtime.command({'id': 1, 'kind': 'send_message', 'peer_id': '5', 'body': 'Hello'})
        self.client.send_message.assert_awaited_once()
        completion = self.transport.post.await_args.args[1]
        self.assertEqual(completion['status'], 'unknown')

    async def test_media_delivery_preserves_filename_and_caption(self):
        directory = self.runtime.media_dir / 'account_1'
        directory.mkdir(parents=True)
        (directory / 'sample.bin').write_bytes(b'file content')
        self.client.send_file.return_value = self.message()
        await self.runtime.command({'id': 2, 'kind': 'send_media', 'peer_id': '5', 'body': '**literal caption**', 'payload': {'media_path': 'account_1/sample.bin', 'media_name': 'notes.txt'}})
        args = self.client.send_file.await_args
        self.assertEqual(args.args[1].name, 'notes.txt')
        self.assertEqual(args.args[1].getvalue(), b'file content')
        self.assertEqual(args.kwargs['caption'], '**literal caption**')
        self.assertIsNone(args.kwargs['parse_mode'])

    async def test_sync_cannot_bypass_an_active_telegram_wait(self):
        import time
        self.runtime.wait_until = time.time() + 60
        self.runtime.sync = AsyncMock()
        self.runtime.request_sync()
        self.assertIsNone(self.runtime.sync_task)

    async def test_profile_uses_telegram_name_and_a_private_small_photo(self):
        me = SimpleNamespace(id=123, first_name='Alice', last_name='Smith', username='alice', photo=True)
        self.client.download_profile_photo = AsyncMock(return_value=b'\xff\xd8\xff' + b'fake jpeg for unit test')
        profile = await read_profile(self.client, me, 1, self.runtime.media_dir)
        self.assertEqual(profile['telegram_name'], 'Alice Smith')
        self.assertEqual(profile['telegram_username'], 'alice')
        self.assertEqual(profile['profile_photo_path'], 'account_1/profile.jpg')
        self.assertTrue((self.runtime.media_dir / profile['profile_photo_path']).is_file())
        self.client.download_profile_photo.assert_awaited_once_with(me, file=bytes, download_big=False)

    async def test_profile_without_a_photo_keeps_a_name_and_allows_initials(self):
        me = SimpleNamespace(id=123, first_name='Alice', last_name=None, username=None, photo=None)
        profile = await read_profile(self.client, me, 1, self.runtime.media_dir)
        self.assertEqual(profile['telegram_name'], 'Alice')
        self.assertIsNone(profile['profile_photo_path'])

    async def test_account_lock_is_released_even_if_stopped_immediately(self):
        self.runtime.start()
        second = AccountRuntime(1, 12345, 'a' * 32, self.temp.name, 'secret', transport=self.transport,
                                media_dir=self.temp.name + '/media', client_factory=lambda *args, **kwargs: self.client)
        with self.assertRaises(RuntimeError):
            second.start()
        await self.runtime.stop()
        second.start()
        await second.stop()


if __name__ == '__main__':
    unittest.main()
