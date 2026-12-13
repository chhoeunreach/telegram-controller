# Ubuntu 24.04 LTS deployment notes

1. Use a supported Ubuntu LTS host, provision dedicated database and Redis (never share production HRMS/POS queues), and restrict ports with a firewall.
2. Deploy a fresh Laravel application to `/var/www/telegram-crm`, merge the Laravel overlay, install Composer dependencies, configure a unique APP_KEY and database, run migrations.
3. Deploy Python files to `/opt/telegram-crm/telethon`, create `telegramcrm` service user, install virtualenv requirements, store `.env` as `/etc/telegram-crm/telethon.env` mode 0600, owned by root with service-user read access via an appropriate protected group or systemd credentials.
4. Create `/opt/telegram-crm/telethon/private_sessions` owned by `telegramcrm` with mode 0700. Sessions are bearer credentials; restrict backup access.
5. Place systemd units in `/etc/systemd/system/`; `sudo systemctl daemon-reload` and enable `crm-event-consumer.service`. For a PILOT account, authorize interactively as the same service user and enable `crm-telethon@1.service` and `crm-sender@1.service`.
6. Configure Nginx site, DNS, TLS certificate, and Laravel trusted proxies; require HTTPS. Protect staff accounts with MFA and enforce authorization policies.
7. Add log rotation, metrics, backups, restore testing, and alerting before expanding beyond pilot.

**Not for 100-account rollout:** Per-account worker and sender processes on one host are only a pilot design. Replace with a distributed supervisor, encrypted session vault, atomic send queue, and worker leases before scale-up. Do not deploy the example dev Docker ports to the public internet.
