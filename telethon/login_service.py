"""Private localhost bridge for Telethon phone/QR authorization.

Laravel authenticates users and owns account permissions. This service accepts
only the shared server token; login codes/passwords remain in request memory.
"""
import asyncio
import base64
import hmac
import io
import os
import secrets
import time
from dataclasses import dataclass, field
from pathlib import Path

from aiohttp import web
from dotenv import load_dotenv, dotenv_values
import qrcode
import qrcode.image.svg
from telethon import TelegramClient
from telethon.errors import (
    FloodWaitError, PasswordHashInvalidError, PhoneCodeExpiredError,
    PhoneCodeInvalidError, PhoneNumberInvalidError, RPCError,
    SessionPasswordNeededError,
)
from client_runtime import AccountRuntime
from account_profile import read_profile
from file_lock import acquire_file_lock

load_dotenv(Path(__file__).with_name('.env'))
os.umask(0o077)
TTL = 300


@dataclass
class Flow:
    account_id: int
    client: object
    lease: object
    phone: str | None
    expires_at: float = field(default_factory=lambda: time.time() + TTL)
    state: str = 'starting'
    code_hash: str | None = None
    qr_image: str | None = None
    qr_expires_at: float | None = None
    task: asyncio.Task | None = None
    profile: dict | None = None
    closed: bool = False
    lock: asyncio.Lock = field(default_factory=asyncio.Lock)

    def public(self):
        result = {'state': self.state, 'expires_at': int(self.expires_at)}
        if self.state == 'qr':
            result.update(qr_image=self.qr_image, qr_expires_at=self.qr_expires_at)
        if self.state == 'authorized':
            result['phone'] = self.phone
            result['profile'] = self.profile
        return result


class LoginService:
    def __init__(self, token=None, api_id=None, api_hash=None, session_dir=None, client_factory=TelegramClient):
        self.token = token or os.getenv('TELEGRAM_LOGIN_TOKEN', '')
        self.api_id = api_id or os.getenv('TELEGRAM_API_ID', '')
        self.api_hash = api_hash or os.getenv('TELEGRAM_API_HASH', '')
        self.session_dir = Path(session_dir or os.getenv('SESSION_DIR', str(Path(__file__).with_name('private_sessions')))).resolve()
        self.factory = client_factory
        self.read_config_file = api_id is None and api_hash is None
        self.flows = {}
        self.accounts = {}
        self.runtimes = {}

    def refresh_configuration(self):
        if self.read_config_file:
            values = dotenv_values(Path(__file__).with_name('.env'))
            self.api_id = values.get('TELEGRAM_API_ID') or os.getenv('TELEGRAM_API_ID', '')
            self.api_hash = values.get('TELEGRAM_API_HASH') or os.getenv('TELEGRAM_API_HASH', '')

    def render_qr(self, flow, qr):
        image = qrcode.make(qr.url, image_factory=qrcode.image.svg.SvgPathImage)
        buffer = io.BytesIO()
        image.save(buffer)
        flow.qr_image = 'data:image/svg+xml;base64,' + base64.b64encode(buffer.getvalue()).decode()
        flow.qr_expires_at = qr.expires.timestamp()

    @property
    def configured(self):
        return str(self.api_id).isdigit() and int(self.api_id) > 0 and len(self.api_hash) == 32 and all(c in '0123456789abcdefABCDEF' for c in self.api_hash)

    async def close(self, flow):
        if flow.closed:
            return
        flow.closed = True
        if flow.task and flow.task is not asyncio.current_task():
            flow.task.cancel()
        try:
            await flow.client.disconnect()
        finally:
            if flow.lease:
                flow.lease.close()
                flow.lease = None
            flow.code_hash = None
            flow.qr_image = None

    async def finish(self, flow):
        me = await flow.client.get_me()
        if not me or not me.phone:
            raise web.HTTPBadRequest(text='A Telegram user account with a phone number is required.')
        actual_phone = '+' + me.phone.lstrip('+')
        if flow.phone and actual_phone != flow.phone:
            raise web.HTTPConflict(text='The session belongs to a different phone number.')
        flow.phone = actual_phone
        flow.profile = await read_profile(flow.client, me, flow.account_id)
        flow.state = 'authorized'
        await self.close(flow)

    async def wait_qr(self, flow, qr):
        try:
            while True:
                try:
                    await qr.wait()
                    async with flow.lock:
                        await self.finish(flow)
                    return
                except asyncio.TimeoutError:
                    async with flow.lock:
                        if time.time() >= flow.expires_at:
                            flow.state = 'expired'
                            await self.close(flow)
                            return
                        await qr.recreate()
                        self.render_qr(flow, qr)
        except SessionPasswordNeededError:
            async with flow.lock:
                flow.state = 'password'
                flow.qr_image = None
        except asyncio.CancelledError:
            raise
        except Exception:
            async with flow.lock:
                flow.state = 'failed'
                await self.close(flow)

    async def start(self, request):
        self.refresh_configuration()
        if not self.configured:
            return web.json_response({'message': 'Add TELEGRAM_API_ID and TELEGRAM_API_HASH to telethon/.env, then check setup again.'}, status=503)
        data = await request.json()
        account_id = data.get('account_id')
        method = data.get('method')
        phone = data.get('phone')
        if not isinstance(account_id, int) or account_id < 1 or method not in ('phone', 'qr'):
            raise web.HTTPBadRequest(text='Invalid login request.')
        if method == 'phone' and (not isinstance(phone, str) or not phone.startswith('+') or not phone[1:].isdigit() or not 7 <= len(phone[1:]) <= 15):
            raise web.HTTPBadRequest(text='Use a phone number in international format, for example +85512345678.')
        if account_id in self.accounts:
            raise web.HTTPConflict(text='A login is already in progress for this account.')
        self.session_dir.mkdir(mode=0o700, parents=True, exist_ok=True)
        lease = open(self.session_dir / f'account_{account_id}.lock', 'a+')
        try:
            acquire_file_lock(lease)
        except BlockingIOError:
            lease.close()
            raise web.HTTPConflict(text='This account is in use. Stop its worker before signing in again.')
        client = self.factory(str(self.session_dir / f'account_{account_id}'), int(self.api_id), self.api_hash, flood_sleep_threshold=0)
        flow = Flow(account_id, client, lease, phone if method == 'phone' else None)
        token = secrets.token_urlsafe(32)
        self.flows[token] = flow
        self.accounts[account_id] = token
        try:
            async with flow.lock:
                await client.connect()
                if await client.is_user_authorized():
                    await self.finish(flow)
                elif method == 'phone':
                    try:
                        sent = await client.send_code_request(phone)
                        flow.code_hash = sent.phone_code_hash
                        flow.state = 'code'
                    except SessionPasswordNeededError:
                        flow.state = 'password'
                else:
                    qr = await client.qr_login()
                    self.render_qr(flow, qr)
                    flow.state = 'qr'
                    flow.task = asyncio.create_task(self.wait_qr(flow, qr))
            return web.json_response({'flow_id': token, **flow.public()})
        except BaseException:
            await self.close(flow)
            self.flows.pop(token, None)
            self.accounts.pop(account_id, None)
            raise

    async def action(self, request):
        flow = self.flows.get(request.match_info['flow'])
        if not flow:
            raise web.HTTPNotFound(text='Login expired. Start again.')
        async with flow.lock:
            if time.time() >= flow.expires_at:
                flow.state = 'expired'
                await self.close(flow)
            action = request.match_info['action']
            if action == 'cancel':
                await self.close(flow)
                self.flows.pop(request.match_info['flow'], None)
                self.accounts.pop(flow.account_id, None)
                return web.json_response({'state': 'cancelled'})
            if action == 'status':
                return web.json_response(flow.public())
            data = await request.json()
            if action == 'code' and flow.state == 'code':
                code = data.get('code', '')
                if not isinstance(code, str) or not code.isdigit() or not 4 <= len(code) <= 8:
                    raise web.HTTPBadRequest(text='Enter the login code from Telegram.')
                try:
                    await flow.client.sign_in(phone=flow.phone, code=code, phone_code_hash=flow.code_hash)
                    await self.finish(flow)
                except SessionPasswordNeededError:
                    flow.state = 'password'
                    flow.code_hash = None
            elif action == 'password' and flow.state == 'password':
                password = data.get('password')
                if not isinstance(password, str) or not password or len(password) > 256:
                    raise web.HTTPBadRequest(text='Enter your Telegram two-step verification password.')
                await flow.client.sign_in(password=password)
                await self.finish(flow)
            else:
                raise web.HTTPConflict(text='This login step is no longer available. Refresh or start again.')
            return web.json_response(flow.public())

    async def cleanup(self):
        while True:
            await asyncio.sleep(5)
            for token, flow in list(self.flows.items()):
                if time.time() >= flow.expires_at:
                    async with flow.lock:
                        await self.close(flow)
                        self.flows.pop(token, None)
                        self.accounts.pop(flow.account_id, None)

    async def lifecycle(self, app):
        task = asyncio.create_task(self.cleanup())
        yield
        task.cancel()
        await asyncio.gather(task, return_exceptions=True)
        await asyncio.gather(*(self.close(flow) for flow in list(self.flows.values())), return_exceptions=True)
        await asyncio.gather(*(runtime.stop() for runtime in self.runtimes.values()), return_exceptions=True)

    async def worker(self, request):
        account_id = int(request.match_info['account'])
        action = request.match_info['action']
        runtime = self.runtimes.get(account_id)
        if action == 'status':
            return web.json_response(runtime.public() if runtime else {'state': 'stopped', 'syncing': False})
        if action == 'stop':
            if runtime:
                await runtime.stop()
            return web.json_response({'state': 'stopped', 'syncing': False})
        self.refresh_configuration()
        if not self.configured:
            raise web.HTTPServiceUnavailable(text='Set up Telegram API credentials first.')
        if action == 'start':
            if runtime and runtime.task and not runtime.task.done():
                return web.json_response(runtime.public())
            runtime = AccountRuntime(account_id, self.api_id, self.api_hash, self.session_dir, self.token)
            try:
                runtime.start()
            except RuntimeError:
                raise web.HTTPConflict(text='The account is in use by a login flow or another worker.')
            self.runtimes[account_id] = runtime
            return web.json_response(runtime.public())
        if not runtime or runtime.state != 'running':
            raise web.HTTPConflict(text='Start account sync before refreshing chats.')
        runtime.request_sync()
        return web.json_response(runtime.public())

    async def remove_account(self, request):
        account_id = int(request.match_info['account'])
        runtime = self.runtimes.get(account_id)
        if runtime:
            await runtime.stop()
            self.runtimes.pop(account_id, None)
        token = self.accounts.get(account_id)
        if token:
            flow = self.flows.get(token)
            if flow:
                async with flow.lock:
                    await self.close(flow)
                self.flows.pop(token, None)
            self.accounts.pop(account_id, None)
        self.session_dir.mkdir(parents=True, exist_ok=True, mode=0o700)
        with open(self.session_dir / f'account_{account_id}.lock', 'a+') as lease:
            try:
                acquire_file_lock(lease)
            except BlockingIOError:
                raise web.HTTPConflict(text='Another worker is using this account. Stop it before removal.')
            for suffix in ('.session', '.session-journal', '.session-wal', '.session-shm'):
                (self.session_dir / f'account_{account_id}{suffix}').unlink(missing_ok=True)
        return web.json_response({'removed': True})

    def app(self):
        @web.middleware
        async def guard(request, handler):
            provided = request.headers.get('Authorization', '').removeprefix('Bearer ')
            if not self.token or not hmac.compare_digest(provided, self.token):
                return web.json_response({'message': 'Unauthorized.'}, status=401)
            try:
                async with asyncio.timeout(30):
                    response = await handler(request)
            except FloodWaitError as exc:
                response = web.json_response({'message': f'Telegram rate limit. Try again in {exc.seconds} seconds.'}, status=429)
            except (PhoneCodeInvalidError, PasswordHashInvalidError):
                response = web.json_response({'message': 'Incorrect code or password. Please try again.'}, status=422)
            except PhoneCodeExpiredError:
                response = web.json_response({'message': 'The Telegram code expired. Cancel and start again.'}, status=422)
            except PhoneNumberInvalidError:
                response = web.json_response({'message': 'Telegram rejected this phone number.'}, status=422)
            except web.HTTPException as exc:
                response = web.json_response({'message': exc.text}, status=exc.status)
            except (TimeoutError, OSError, RPCError):
                response = web.json_response({'message': 'Telegram could not complete this request. Try again shortly.'}, status=502)
            except Exception:
                response = web.json_response({'message': 'The Telegram login service could not complete this request.'}, status=500)
            response.headers['Cache-Control'] = 'no-store'
            return response

        app = web.Application(middlewares=[guard], client_max_size=8192)
        async def health(request):
            self.refresh_configuration()
            return web.json_response({'configured': self.configured})
        app.router.add_get('/health', health)
        app.router.add_post('/flows', self.start)
        app.router.add_post('/flows/{flow}/{action:status|code|password|cancel}', self.action)
        app.router.add_post('/workers/{account:[1-9][0-9]*}/{action:start|stop|status|sync}', self.worker)
        app.router.add_post('/accounts/{account:[1-9][0-9]*}/remove', self.remove_account)
        app.cleanup_ctx.append(self.lifecycle)
        return app


if __name__ == '__main__':
    service = LoginService()
    if not service.token:
        raise SystemExit('Set TELEGRAM_LOGIN_TOKEN in telethon/.env before starting the service.')
    web.run_app(service.app(), host='127.0.0.1', port=8091, access_log=None)
