"""Utility script to download profile photos for all Telegram dialogs (Users, Groups, Channels)
and register them in the CRM database.
"""
import asyncio
import os
import sqlite3
from pathlib import Path
from telethon import TelegramClient, utils
from telethon.errors import RPCError

ROOT_DIR = Path(__file__).resolve().parent.parent
MEDIA_DIR = ROOT_DIR / 'laravel/storage/app/private/telegram'
DB_PATH = ROOT_DIR / 'laravel/database/database.sqlite'
SESSIONS_DIR = Path(__file__).resolve().parent / 'private_sessions'

# Read .env from telethon/.env
env_file = Path(__file__).with_name('.env')
env_vars = {}
if env_file.exists():
    for line in env_file.read_text().splitlines():
        if '=' in line and not line.strip().startswith('#'):
            k, v = line.split('=', 1)
            env_vars[k.strip()] = v.strip().strip('"').strip("'")

API_ID = int(env_vars.get('TELEGRAM_API_ID', os.getenv('TELEGRAM_API_ID', '0')))
API_HASH = env_vars.get('TELEGRAM_API_HASH', os.getenv('TELEGRAM_API_HASH', ''))


async def sync_photos_for_account(session_file: Path):
    name = session_file.stem
    if not name.startswith('account_'):
        return
    account_id = name.split('_')[1]
    print(f"Connecting to {name}...")

    client = TelegramClient(str(session_file.with_suffix('')), API_ID, API_HASH)
    try:
        await client.connect()
        if not await client.is_user_authorized():
            print(f"[{name}] Not authorized.")
            return

        dialog_dir = MEDIA_DIR / f'account_{account_id}' / 'dialogs'
        dialog_dir.mkdir(parents=True, exist_ok=True, mode=0o700)

        conn = sqlite3.connect(str(DB_PATH))
        cursor = conn.cursor()

        print(f"[{name}] Downloading dialog profile photos...")
        count = 0
        async for dialog in client.iter_dialogs(limit=100):
            entity = dialog.entity
            peer = str(utils.get_peer_id(entity))
            target = dialog_dir / f'{peer}.jpg'

            if getattr(entity, 'photo', None) and not target.exists():
                try:
                    content = await client.download_profile_photo(entity, file=bytes, download_big=False)
                    if isinstance(content, bytes) and content.startswith(b'\xff\xd8\xff'):
                        target.write_bytes(content)
                        count += 1
                except Exception as e:
                    pass

            if target.is_file():
                photo_rel = f'account_{account_id}/dialogs/{peer}.jpg'
                cursor.execute(
                    "UPDATE crm_conversations SET photo_path = ? WHERE telegram_account_id = ? AND peer_id = ?",
                    (photo_rel, account_id, peer)
                )

        conn.commit()
        conn.close()
        print(f"[{name}] Done! Downloaded/updated {count} dialog photos.")
    finally:
        await client.disconnect()


async def main():
    if not API_ID or not API_HASH:
        print("Missing TELEGRAM_API_ID or TELEGRAM_API_HASH.")
        return

    sessions = list(SESSIONS_DIR.glob('account_*.session'))
    if not sessions:
        print("No active account sessions found.")
        return

    for session in sessions:
        try:
            await sync_photos_for_account(session)
        except Exception as e:
            print(f"Error processing {session.name}: {e}")


if __name__ == '__main__':
    asyncio.run(main())

