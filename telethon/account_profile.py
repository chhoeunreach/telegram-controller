"""Read account identity and cache a small private Telegram profile photo."""
import os
from pathlib import Path

from telethon.errors import RPCError


def media_root():
    return Path(os.getenv('TELEGRAM_MEDIA_DIR', str(Path(__file__).resolve().parent.parent / 'laravel/storage/app/private/telegram'))).resolve()


async def read_profile(client, me, account_id, root=None):
    name = ' '.join(part for part in [getattr(me, 'first_name', None), getattr(me, 'last_name', None)] if part).strip()
    profile = {'telegram_name': name[:255] or None, 'telegram_username': getattr(me, 'username', None),
               'telegram_user_id': str(me.id) if getattr(me, 'id', None) else None, 'profile_photo_path': None}
    directory = Path(root or media_root()) / f'account_{account_id}'
    target = directory / 'profile.jpg'
    if getattr(me, 'photo', None):
        try:
            content = await client.download_profile_photo(me, file=bytes, download_big=False)
            if isinstance(content, bytes) and content.startswith(b'\xff\xd8\xff') and len(content) <= 1024 * 1024:
                directory.mkdir(parents=True, exist_ok=True, mode=0o700)
                temporary = directory / 'profile.jpg.part'
                temporary.write_bytes(content)
                temporary.chmod(0o600)
                temporary.replace(target)
        except (RPCError, OSError, ValueError):
            pass
        if target.is_file():
            profile['profile_photo_path'] = f'account_{account_id}/profile.jpg'
    return profile
