# Telegram client architecture

## Current client path

- React uses Laravel session-authenticated APIs. Account permissions cover conversations, contacts, history requests, attachments, and worker controls.
- A private Python service on `127.0.0.1:8091` handles phone/QR authorization and manages one long-running Telethon client per active account.
- The service owns incoming updates, contacts/dialog synchronization, history reads, file transfers, and sending through that same account client. It authenticates to Laravel's `/crm/worker` endpoints using the server-only shared token.
- The Laravel database is the durable command queue. SQLite works for local use; MySQL remains available for larger deployments. The new client path does not require Redis or direct Python database access.
- Login is followed by automatic worker startup. Accounts provides Start sync, Pause sync, and Sync chats & contacts. Active workers stop when the Python service stops; restart them from Accounts after a service restart.
- Initial synchronization imports up to 100 recent dialogs and 20 messages per dialog. Load older history imports additional pages of 100 messages. The conversation list currently returns up to 500 stored chats. Contact listing is paginated.
- Broadcast channels are read-only unless Telegram reports posting rights. Telegram remains the authority for group restrictions and other permissions.

## Files and delivery

Media is private on the server. Laravel and Python must share `TELEGRAM_MEDIA_DIR`; their defaults resolve to `laravel/storage/app/private/telegram`. Account directories and generated names prevent browser-controlled filesystem paths. Downloads require account access; HTML/SVG and other active content are served as attachments. Upload/download limits are 20 MB per file. Larger Telegram attachments display a size-limit notice.

Queued sends have client-generated idempotency keys. A worker atomically claims a command once; unconfirmed delivery is shown as unknown instead of automatically resending. If a worker stops during processing, check Telegram before resubmitting. History and message imports upsert by account/peer/message ID; older history must not overwrite newer edits or clear deletion markers.

Phone codes and two-step passwords are request-only. Unfinished login flows expire after five minutes; QR codes renew within that window. API credentials are saved only by the explicitly configured setup user. Session files remain local Telethon SQLite sessions. File locks prevent the new service, legacy worker, and CLI authorization from opening the same account session concurrently.

## Legacy path

`worker.py`, Redis Streams, and `crm:consume-events` remain for the original MySQL/Redis private-text pilot. Do not run that worker and the new native client for the same account. `sender.py` is deprecated. `TELEGRAM_REDIS_WAKEUP=true` enables the optional legacy reply wakeup hint; native clients poll the database-backed HTTP command API.

## Practical limits

This is a pilot, not a verified replacement for every official Telegram feature. Secret Chats, calls, Stories, joining/creating groups, contact editing, read receipts, and Telegram's complete administrative feature set are not implemented. Some deletion events omit a peer and cannot safely be applied across channels. Contacts that were removed in Telegram may remain in the imported contact snapshot until reconciliation is added.

Session encryption, retention enforcement, distributed worker ownership, multi-process scaling, message reconciliation after extended outages, and load tests are still needed for production. Use a single native client service process and TLS when exposing the application beyond localhost. Do not store media under a public web directory.
