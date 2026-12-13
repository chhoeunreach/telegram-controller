"""One Telethon client per account: dialogs, contacts, files, history and sending.

Uses the authenticated Laravel worker API and its durable database command queue.
Neither MySQL client access nor Redis is needed by this runtime.
"""
import asyncio
import hashlib
import io
import os
import time
from pathlib import Path

import aiohttp
from telethon import TelegramClient, events, functions, utils
from telethon.errors import FloodWaitError, RPCError
from account_profile import read_profile
from file_lock import acquire_file_lock

MAX_MEDIA = 20 * 1024 * 1024


class Transport:
    def __init__(self, account_id, token, base_url=None):
        self.url = (base_url or os.getenv('CRM_BACKEND_URL', 'http://127.0.0.1:8000')).rstrip('/') + f'/crm/worker/{account_id}'
        self.token = token
        self.session = None

    async def post(self, path, data=None, retries=1):
        if self.session is None:
            self.session = aiohttp.ClientSession(timeout=aiohttp.ClientTimeout(total=15), headers={'Authorization': 'Bearer ' + self.token, 'Accept': 'application/json'})
        for attempt in range(retries):
            try:
                async with self.session.post(self.url + path, json=data or {}) as response:
                    if response.status >= 400:
                        raise RuntimeError(f'Dashboard worker API returned HTTP {response.status}.')
                    return await response.json()
            except (aiohttp.ClientError, TimeoutError, RuntimeError):
                if attempt + 1 == retries:
                    raise
                await asyncio.sleep(attempt + 1)

    async def close(self):
        if self.session:
            await self.session.close()


class AccountRuntime:
    def __init__(self, account_id, api_id, api_hash, session_dir, token, client_factory=TelegramClient, transport=None, media_dir=None):
        self.account_id = account_id
        self.session_dir = Path(session_dir)
        self.media_dir = Path(media_dir or os.getenv('TELEGRAM_MEDIA_DIR', str(Path(__file__).resolve().parent.parent / 'laravel/storage/app/private/telegram'))).resolve()
        self.client_factory = client_factory
        self.api_id, self.api_hash = api_id, api_hash
        self.client = None
        self.transport = transport or Transport(account_id, token)
        self.task = None
        self.sync_task = None
        self.lease = None
        self.state = 'stopped'
        self.error = None
        self.last_sync = None
        self.progress = 0
        self.wait_until = 0
        self._resources_closed = False
        self._sync_lock = asyncio.Lock()

    def public(self):
        return {'state': self.state, 'error': self.error, 'syncing': bool(self.sync_task and not self.sync_task.done()), 'last_sync': self.last_sync, 'dialogs_synced': self.progress, 'wait_until': self.wait_until}

    def start(self):
        if self.task and not self.task.done():
            return
        self.session_dir.mkdir(parents=True, exist_ok=True, mode=0o700)
        self.lease = open(self.session_dir / f'account_{self.account_id}.lock', 'a+')
        try:
            acquire_file_lock(self.lease)
        except BlockingIOError:
            self.lease.close()
            self.lease = None
            raise RuntimeError('The account is already in use by a login flow or another worker.') from None
        self.state = 'starting'
        self._resources_closed = False
        try:
            self.client = self.client_factory(str(self.session_dir / f'account_{self.account_id}'), int(self.api_id), self.api_hash, flood_sleep_threshold=0)
        except Exception:
            self.lease.close()
            self.lease = None
            raise
        self.task = asyncio.create_task(self.run())

    async def stop(self):
        if self.task:
            self.task.cancel()
            await asyncio.gather(self.task, return_exceptions=True)
        # Cancellation can happen before run() enters its try/finally block.
        await self.close_resources()
        self.state = 'stopped'

    async def close_resources(self):
        if self._resources_closed:
            return
        self._resources_closed = True
        try:
            if self.client:
                await self.client.disconnect()
        finally:
            await self.transport.close()
            if self.lease:
                self.lease.close()
                self.lease = None

    async def event(self, data):
        await self.transport.post('/events', data, retries=3)

    async def dialog(self, entity):
        peer = str(utils.get_peer_id(entity))
        kind = 'channel' if getattr(entity, 'broadcast', False) else 'group' if getattr(entity, 'megagroup', False) or entity.__class__.__name__ in ('Chat', 'ChatForbidden') else 'private'
        # Broadcast posting requires administrator rights. Telegram enforces all other permissions.
        read_only = kind == 'channel' and not (getattr(entity, 'creator', False) or getattr(getattr(entity, 'admin_rights', None), 'post_messages', False))
        title = utils.get_display_name(entity) or peer
        owner = bool(getattr(entity, 'creator', False))
        member = owner or not (getattr(entity, 'left', False) or getattr(entity, 'kicked', False))

        photo_path = None
        if getattr(entity, 'photo', None):
            directory = self.media_dir / f'account_{self.account_id}' / 'dialogs'
            target = directory / f'{peer}.jpg'
            if not target.exists():
                try:
                    content = await self.client.download_profile_photo(entity, file=bytes, download_big=False)
                    if isinstance(content, bytes) and content.startswith(b'\xff\xd8\xff') and len(content) <= 1024 * 1024:
                        directory.mkdir(parents=True, exist_ok=True, mode=0o700)
                        temp = directory / f'{peer}.jpg.part'
                        temp.write_bytes(content)
                        temp.replace(target)
                except (RPCError, OSError, ValueError, AttributeError, TypeError):
                    pass
            if target.is_file():
                photo_path = f'account_{self.account_id}/dialogs/{peer}.jpg'

        await self.event({'type': 'dialog', 'peer_id': peer, 'peer_type': kind, 'title': title[:255], 'photo_path': photo_path, 'read_only': bool(read_only), 'is_owner': owner, 'is_member': bool(member)})
        return peer

    async def snapshot(self, message, peer):
        if not getattr(message, 'id', None):
            return
        try:
            sender = await message.get_sender()
            sender_name = utils.get_display_name(sender) if sender else None
        except (ValueError, RPCError):
            sender_name = None
        data = {'type': 'message', 'peer_id': str(peer), 'message_id': message.id, 'body': message.raw_text or '',
                'outgoing': bool(message.out), 'date': message.date.isoformat() if message.date else None,
                'edited_at': message.edit_date.isoformat() if message.edit_date else None, 'sender_name': (sender_name or '')[:255]}
        file = message.file
        if file:
            size = file.size or 0
            data.update(media_name=(file.name or ('Photo' if message.photo else 'Attachment'))[:255], media_mime=(file.mime_type or 'application/octet-stream')[:255], media_size=size)
            if size > MAX_MEDIA:
                data['media_state'] = 'too_large'
            else:
                directory = self.media_dir / f'account_{self.account_id}'
                directory.mkdir(parents=True, exist_ok=True, mode=0o700)
                media = getattr(message, 'document', None) or getattr(message, 'photo', None)
                media_id = getattr(media, 'id', 0)
                name = hashlib.sha256(f'{peer}:{message.id}:{media_id}'.encode()).hexdigest()[:32] + '.bin'
                target = directory / name
                if not target.exists():
                    temporary = directory / (name + '.part')
                    try:
                        def progress(current, total):
                            if current > MAX_MEDIA:
                                raise ValueError('Attachment exceeds the configured download limit.')
                        with temporary.open('wb') as stream:
                            result = await message.download_media(file=stream, progress_callback=progress)
                        if result is not None and temporary.stat().st_size <= MAX_MEDIA:
                            temporary.replace(target)
                    except (RPCError, OSError, ValueError, AttributeError, TypeError):
                        pass
                    finally:
                        temporary.unlink(missing_ok=True)
                data['media_state'] = 'available' if target.exists() else 'unavailable'
                if target.exists():
                    data['media_path'] = f'account_{self.account_id}/{name}'
        await self.event(data)

    async def history(self, peer, before=0, limit=100):
        count = 0
        async for message in self.client.iter_messages(int(peer), limit=limit, offset_id=int(before)):
            await self.snapshot(message, peer)
            count += 1
        await self.event({'type': 'history', 'peer_id': str(peer), 'history_complete': count < limit})

    async def sync(self):
        async with self._sync_lock:
            self.error = None
            self.progress = 0
            try:
                me = await self.client.get_me()
                await self.event({'type': 'profile', **await read_profile(self.client, me, self.account_id, self.media_dir)})
                contacts = await self.client(functions.contacts.GetContactsRequest(hash=0))
                batch = []
                for user in contacts.users:
                    if getattr(user, 'deleted', False):
                        continue
                    batch.append({'peer_id': str(user.id), 'name': (utils.get_display_name(user) or str(user.id))[:255], 'username': user.username, 'phone': user.phone})
                    if len(batch) == 100:
                        await self.event({'type': 'contacts', 'contacts': batch})
                        batch = []
                if batch:
                    await self.event({'type': 'contacts', 'contacts': batch})
                async for dialog in self.client.iter_dialogs(limit=100):
                    peer = await self.dialog(dialog.entity)
                    await self.history(peer, limit=20)
                    self.progress += 1
                self.last_sync = int(time.time())
            except asyncio.CancelledError:
                raise
            except FloodWaitError as exc:
                self.wait_until = time.time() + exc.seconds
                self.error = f'Telegram requested a {exc.seconds}-second wait. Sync again after that time.'
            except Exception:
                self.error = 'Some contacts or chats could not be synchronized. Check the connection and sync again.'

    def request_sync(self):
        if time.time() < self.wait_until:
            return
        if not self.sync_task or self.sync_task.done():
            self.sync_task = asyncio.create_task(self.sync())

    def media_file(self, relative):
        path = (self.media_dir / relative).resolve()
        root = (self.media_dir / f'account_{self.account_id}').resolve()
        if not path.is_relative_to(root) or path.suffix != '.bin' or not path.is_file() or path.stat().st_size > MAX_MEDIA:
            raise ValueError('Attachment is unavailable.')
        return path

    async def command(self, row):
        payload = row.get('payload') or {}
        result = {'status': 'failed', 'error': 'The Telegram operation failed.'}
        try:
            if row['kind'] == 'history':
                await self.history(row['peer_id'], payload.get('before', 0))
                result = {'status': 'sent'}
            else:
                peer = await self.client.get_input_entity(int(row['peer_id']))
                if row['kind'] == 'send_media':
                    path = self.media_file(payload.get('media_path', ''))
                    with path.open('rb') as source:
                        upload = io.BytesIO(source.read())
                    upload.name = payload.get('media_name') or 'attachment'
                    message = await self.client.send_file(peer, upload, caption=row['body'], parse_mode=None)
                else:
                    message = await self.client.send_message(peer, row['body'], parse_mode=None)
                # Persist a snapshot explicitly; do not depend on receiving our own update.
                await self.snapshot(message, row['peer_id'])
                result = {'status': 'sent', 'telegram_message_id': str(message.id)}
        except FloodWaitError as exc:
            self.wait_until = time.time() + exc.seconds
            result = {'status': 'failed', 'error': f'Telegram requested a wait of {exc.seconds} seconds.'}
        except RPCError:
            result = {'status': 'failed', 'error': 'Telegram rejected the operation. Check chat permissions or account restrictions.'}
        except ValueError:
            result = {'status': 'failed', 'error': 'The chat or attachment is unavailable. Sync the account and try again.'}
        except asyncio.CancelledError:
            # A claimed delivery may have reached Telegram. Never automatically resend it.
            raise
        except Exception:
            result = {'status': 'unknown', 'error': 'Delivery could not be confirmed. Check Telegram before sending again.'}
        await self.transport.post(f"/commands/{row['id']}", result, retries=3)

    async def loop(self):
        next_heartbeat = 0
        while True:
            try:
                if not self.client.is_connected():
                    self.state = 'reconnecting'
                    await asyncio.sleep(2)
                    continue
                self.state = 'running'
                if time.monotonic() >= next_heartbeat:
                    await self.event({'type': 'heartbeat'})
                    next_heartbeat = time.monotonic() + 20
                if time.time() < self.wait_until:
                    await asyncio.sleep(2)
                    continue
                row = (await self.transport.post('/claim')).get('command')
                if row:
                    await self.command(row)
            except asyncio.CancelledError:
                raise
            except Exception:
                self.error = 'Connection to the dashboard was interrupted. Reconnecting automatically.'
            await asyncio.sleep(2)

    async def run(self):
        async def incoming(event):
            try:
                chat = await event.get_chat()
                peer = await self.dialog(chat)
                await self.snapshot(event.message, peer)
            except Exception:
                self.error = 'A message could not be synchronized. Use Sync chats to reconcile recent history.'

        async def deleted(event):
            if event.chat_id:
                try:
                    await self.event({'type': 'deleted', 'peer_id': str(event.chat_id), 'message_ids': event.deleted_ids})
                except Exception:
                    self.error = 'A deletion update could not be synchronized.'

        self.client.add_event_handler(incoming, events.NewMessage())
        self.client.add_event_handler(incoming, events.MessageEdited())
        self.client.add_event_handler(deleted, events.MessageDeleted())
        try:
            await self.client.connect()
            if not await self.client.is_user_authorized():
                self.state = 'unauthorized'
                self.error = 'This Telegram session needs to sign in again.'
                return
            self.state = 'running'
            await self.event({'type': 'heartbeat'})
            self.request_sync()
            await self.loop()
        except asyncio.CancelledError:
            raise
        except Exception:
            self.state = 'failed'
            self.error = 'The account could not connect. Check its session, credentials, and network.'
        finally:
            if self.sync_task:
                self.sync_task.cancel()
                await asyncio.gather(self.sync_task, return_exceptions=True)
            await self.close_resources()
