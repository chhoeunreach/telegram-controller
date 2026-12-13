import asyncio
import json
import tempfile
import unittest
from pathlib import Path
from datetime import datetime, timedelta, timezone
from types import SimpleNamespace
from unittest.mock import AsyncMock, patch

from aiohttp import web
from telethon.errors import SessionPasswordNeededError, PhoneCodeInvalidError
from file_lock import acquire_file_lock
from login_service import LoginService


class Request:
    def __init__(self, data=None, flow=None, action=None, token='server-secret'):
        self.data = data or {}
        self.match_info = {'flow': flow, 'action': action}
        self.headers = {'Authorization': 'Bearer ' + token}

    async def json(self):
        return self.data


class LoginTests(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.client = SimpleNamespace(
            connect=AsyncMock(), disconnect=AsyncMock(),
            is_user_authorized=AsyncMock(return_value=False),
            send_code_request=AsyncMock(return_value=SimpleNamespace(phone_code_hash='private-code-hash')),
            sign_in=AsyncMock(), get_me=AsyncMock(return_value=SimpleNamespace(phone='85512345678')),
            qr_login=AsyncMock(),
        )
        self.service = LoginService(token='server-secret', api_id=1234, api_hash='a' * 32,
                                    session_dir=self.temp.name, client_factory=lambda *args, **kwargs: self.client)

    async def asyncTearDown(self):
        tasks = [flow.task for flow in self.service.flows.values() if flow.task]
        for flow in self.service.flows.values():
            await self.service.close(flow)
        await asyncio.gather(*tasks, return_exceptions=True)
        self.temp.cleanup()

    async def start(self, method='phone'):
        response = await self.service.start(Request({'account_id': 1, 'method': method, 'phone': '+85512345678'}))
        return json.loads(response.text)

    async def test_phone_code_authorizes_and_disconnects_without_returning_secrets(self):
        start = await self.start()
        self.assertEqual(start['state'], 'code')
        self.assertNotIn('phone_code_hash', start)
        result = await self.service.action(Request({'code': '12345'}, start['flow_id'], 'code'))
        self.assertEqual(json.loads(result.text)['state'], 'authorized')
        self.client.disconnect.assert_awaited()
        self.assertIsNone(self.service.flows[start['flow_id']].code_hash)

    async def test_two_step_password(self):
        start = await self.start()
        self.client.sign_in.side_effect = [SessionPasswordNeededError(request=None), None]
        result = await self.service.action(Request({'code': '12345'}, start['flow_id'], 'code'))
        self.assertEqual(json.loads(result.text)['state'], 'password')
        result = await self.service.action(Request({'password': 'private-password'}, start['flow_id'], 'password'))
        self.assertEqual(json.loads(result.text)['state'], 'authorized')
        self.assertNotIn('private-password', result.text)

    async def test_qr_is_generated_and_approval_completes(self):
        approved = asyncio.Future()
        self.client.qr_login.return_value = SimpleNamespace(url='tg://login?token=test', expires=datetime.now(timezone.utc) + timedelta(seconds=60), wait=lambda: approved)
        start = await self.start('qr')
        self.assertTrue(start['qr_image'].startswith('data:image/svg+xml;base64,'))
        approved.set_result(None)
        await self.service.flows[start['flow_id']].task
        self.assertEqual(self.service.flows[start['flow_id']].state, 'authorized')

    async def test_qr_requires_two_step_password_when_enabled(self):
        approved = asyncio.Future()
        self.client.qr_login.return_value = SimpleNamespace(url='tg://login?token=test', expires=datetime.now(timezone.utc) + timedelta(seconds=60), wait=lambda: approved)
        start = await self.start('qr')
        approved.set_exception(SessionPasswordNeededError(request=None))
        await self.service.flows[start['flow_id']].task
        self.assertEqual(self.service.flows[start['flow_id']].state, 'password')

    async def test_expired_qr_refreshes_within_the_same_login_flow(self):
        approved = asyncio.Future()
        attempts = 0

        async def wait():
            nonlocal attempts
            attempts += 1
            if attempts == 1:
                raise asyncio.TimeoutError()
            await approved

        qr = SimpleNamespace(url='tg://login?token=first', expires=datetime.now(timezone.utc) + timedelta(seconds=60), wait=wait)

        async def recreate():
            qr.url = 'tg://login?token=refreshed'
        qr.recreate = AsyncMock(side_effect=recreate)
        self.client.qr_login.return_value = qr
        start = await self.start('qr')
        await asyncio.sleep(0)
        flow = self.service.flows[start['flow_id']]
        qr.recreate.assert_awaited_once()
        self.assertNotEqual(start['qr_image'], flow.qr_image)
        self.assertEqual(flow.state, 'qr')
        approved.set_result(None)
        await flow.task
        self.assertEqual(flow.state, 'authorized')

    async def test_qr_refresh_does_not_extend_the_five_minute_login_limit(self):
        qr = SimpleNamespace(url='tg://login?token=test', expires=datetime.now(timezone.utc) + timedelta(seconds=60), wait=AsyncMock(side_effect=asyncio.TimeoutError()), recreate=AsyncMock())
        self.client.qr_login.return_value = qr
        start = await self.start('qr')
        flow = self.service.flows[start['flow_id']]
        flow.expires_at = 0
        await flow.task
        self.assertEqual(flow.state, 'expired')
        qr.recreate.assert_not_awaited()

    async def test_configuration_can_be_reloaded_without_restarting(self):
        self.service.read_config_file = True
        with patch('login_service.dotenv_values', return_value={'TELEGRAM_API_ID': '9876', 'TELEGRAM_API_HASH': 'b' * 32}):
            self.service.refresh_configuration()
        self.assertEqual(self.service.api_id, '9876')
        self.assertTrue(self.service.configured)

    async def test_expired_flow_disconnects_and_rejects_code(self):
        start = await self.start()
        self.service.flows[start['flow_id']].expires_at = 0
        response = await self.service.action(Request(flow=start['flow_id'], action='status'))
        self.assertEqual(json.loads(response.text)['state'], 'expired')
        self.client.disconnect.assert_awaited()
        with self.assertRaises(web.HTTPConflict):
            await self.service.action(Request({'code': '12345'}, start['flow_id'], 'code'))

    async def test_cancel_releases_account_for_retry(self):
        start = await self.start()
        await self.service.action(Request(flow=start['flow_id'], action='cancel'))
        self.assertNotIn(1, self.service.accounts)
        self.assertEqual((await self.start())['state'], 'code')

    async def test_duplicate_login_is_rejected(self):
        await self.start()
        with self.assertRaises(web.HTTPConflict):
            await self.start()

    async def test_service_requires_private_server_token(self):
        guard = self.service.app().middlewares[0]
        handler = AsyncMock()
        response = await guard(Request(token='wrong'), handler)
        self.assertEqual(response.status, 401)
        handler.assert_not_awaited()

    async def test_remove_account_cancels_flow_and_removes_only_its_session_files(self):
        start = await self.start()
        root = Path(self.temp.name)
        for name in ['account_1.session', 'account_1.session-journal', 'account_2.session']:
            (root / name).write_bytes(b'test session')
        request = Request()
        request.match_info['account'] = '1'
        response = await self.service.remove_account(request)
        self.assertTrue(json.loads(response.text)['removed'])
        self.assertFalse((root / 'account_1.session').exists())
        self.assertFalse((root / 'account_1.session-journal').exists())
        self.assertTrue((root / 'account_2.session').exists())
        self.assertNotIn(start['flow_id'], self.service.flows)

    async def test_finished_flow_is_not_disconnected_again_after_a_worker_takes_over(self):
        start = await self.start()
        await self.service.action(Request({'code': '12345'}, start['flow_id'], 'code'))
        self.client.disconnect.assert_awaited_once()
        await self.service.close(self.service.flows[start['flow_id']])
        self.client.disconnect.assert_awaited_once()

    async def test_remove_account_refuses_a_session_owned_by_another_worker(self):
        root = Path(self.temp.name)
        (root / 'account_1.session').write_bytes(b'test session')
        request = Request()
        request.match_info['account'] = '1'
        with (root / 'account_1.lock').open('a+') as lease:
            acquire_file_lock(lease)
            with self.assertRaises(web.HTTPConflict):
                await self.service.remove_account(request)
        self.assertTrue((root / 'account_1.session').exists())

    async def test_invalid_code_is_sanitized_and_flow_is_retryable(self):
        start = await self.start()
        self.client.sign_in.side_effect = PhoneCodeInvalidError(request=None)
        guard = self.service.app().middlewares[0]
        response = await guard(Request({'code': '12345'}, start['flow_id'], 'code'), self.service.action)
        self.assertEqual(response.status, 422)
        self.assertNotIn('12345', response.text)
        self.assertEqual(self.service.flows[start['flow_id']].state, 'code')


if __name__ == '__main__':
    unittest.main()
