# Telegram CRM dashboard

React/TypeScript application built with Vite. Use Node 20+.

Run `npm install && npm run dev`, and start Laravel on `127.0.0.1:8000` plus the Python Telegram client service on `127.0.0.1:8091`. Vite proxies `/crm` and `/login` to Laravel. Open `http://127.0.0.1:5173/login` and sign in with a user created using `php artisan crm:create-user <email>`.

Inbox includes private chats, groups, channels, contacts, private media previews/downloads, outgoing attachments, and paged history. Accounts manages application setup, phone/QR sign-in, and worker synchronization. Customers and Audit are separate unimplemented CRM modules.

Use `npm run build` to type-check and build. See [installation instructions](../docs/INSTALL.md) for the complete local setup and feature limits.
