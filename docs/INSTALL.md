# Local setup

Requires PHP 8.3+ with SQLite/PDO and standard Laravel extensions, Composer, Python 3.11+, and Node 20+. MySQL and Redis are optional for the legacy deployment path.

## Windows development (PowerShell)

Run each server in its own PowerShell window from the repository root. Start the backend:

```powershell
Set-Location .\laravel
composer install
php artisan migrate
php artisan crm:create-user admin@example.test
Set-Location .\public
php -d upload_max_filesize=20M -d post_max_size=24M -S 127.0.0.1:8000 ..\vendor\laravel\framework\src\Illuminate\Foundation\resources\server.php
```

Save the generated password. If a CRM user already exists, skip the user-creation command. In a second window, start React:

```powershell
Set-Location .\frontend
npm install
npm run dev
```

For Telegram features, install and start the Python service in a third window:

```powershell
python -m venv .\telethon\.venv
.\telethon\.venv\Scripts\python.exe -m pip install -r .\telethon\requirements.txt
Set-Location .\telethon
.\.venv\Scripts\python.exe login_service.py
```

Configure the shared `TELEGRAM_LOGIN_TOKEN` in both `.env` files before starting the service. Open `http://127.0.0.1:5173/login` and use the CRM account above.

## Laravel and dashboard

1. `cd laravel && composer install`.
2. Copy `.env.example` to `.env` if it does not exist, then run `php artisan key:generate`.
3. Keep `DB_CONNECTION=sqlite` for local use, create `database/database.sqlite` if missing, and run `php artisan migrate`.
4. Create a CRM login with `php artisan crm:create-user admin@example.test` and save the generated password. Set `TELEGRAM_SETUP_USER_ID` in `.env` to that administrator's user ID to enable Telegram application setup in Accounts.
5. From the repository root, run `npm install --prefix frontend` and `npm run build --prefix frontend`. The build is written to `laravel/public/client`; Laravel serves the complete dashboard after login.
6. Run `bash deploy/run-local-backend.sh` and open `http://127.0.0.1:8000/login`. This starts the complete PHP-hosted dashboard with 20 MB uploads and a 24 MB request limit. Keep the Python service running for Telegram. Node is needed to build, not to serve the dashboard. For frontend development, `cd frontend && npm run dev` is still available on port 5173.

## Telegram service

1. `cd telethon && python3 -m venv .venv && source .venv/bin/activate && pip install -r requirements.txt`.
2. Copy `.env.example` to `.env` if missing. Generate a secret using `python -c "import secrets; print(secrets.token_hex(32))"`. Set the same `TELEGRAM_LOGIN_TOKEN` in `telethon/.env` and `laravel/.env`.
3. Laravel defaults to `TELEGRAM_LOGIN_URL=http://127.0.0.1:8091`; Python defaults to `CRM_BACKEND_URL=http://127.0.0.1:8000`. Both applications default to the same private media directory in `laravel/storage/app/private/telegram`. If overriding `TELEGRAM_MEDIA_DIR`, set the same absolute path in both environments.
4. From `telethon/`, run `python login_service.py`. Keep this service running while using the client. Use one instance. Run `php artisan config:clear` if Laravel's configuration was cached.
5. In Accounts, use Telegram API settings to save your own API ID/hash from `https://my.telegram.org/apps` → API development tools. Credentials are reloaded without restarting the service. Only the configured setup user can change them; the hash is never returned to the browser after saving.
6. Add an account using QR login or a phone number. For QR login, use Telegram → Settings → Devices → Link Desktop Device. Complete two-step verification when prompted. Unfinished attempts expire after five minutes.

## Chats, groups, contacts, and media

Account synchronization starts after successful authorization. Accounts also provides Start sync, Pause sync, and Sync chats & contacts. If the service was restarted, use Start sync for saved sessions.

- Inbox offers All, Private, Groups, and Channels filters.
- Contacts lists synchronized Telegram contacts; Message opens a private conversation in the inbox.
- Load older history first loads older locally stored messages, then requests another Telegram history page when needed. History jobs need account sync running.
- Use the paperclip to send a file with an optional caption. Images, MP4 videos, and supported audio can be previewed; other files can be downloaded. Files remain private and require account permission. Each attachment is limited to 20 MB.
- Queued and sending statuses are displayed. If delivery is uncertain, inspect Telegram before submitting again; unconfirmed commands are not automatically resent.

Initial sync imports 100 recent dialogs with 20 messages each; older history imports use pages of 100 messages. See `ARCHITECTURE.md` for remaining limits and deployment considerations.

## Legacy MySQL/Redis mode

The original `worker.py` and `php artisan crm:consume-events` still require matched MySQL/Redis configuration. They support the original private-text workflow. Do not run a legacy worker and a native client on the same account session. `sender.py` is deprecated. Prefer the native client for groups, contacts, files, and history.

## Checks

- `cd laravel && php artisan test`
- `cd telethon && python -m unittest -v test_login_service test_client_runtime`
- `cd frontend && npm run build`

Automated Telegram tests use fake clients and never send messages to real contacts. Live sign-in, sync, and sending require account authorization and working Telegram network access.

Unfinished QR sign-ins are reused when reopening Accounts and are not listed as connected accounts. An account appears as connected only after Telegram confirms authorization.
