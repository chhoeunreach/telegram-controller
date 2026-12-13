# Telegram CRM backend

Laravel 12 application with session login and authenticated CRM routes.

See [the project README](../README.md#run-the-dashboard-locally) for local setup and [installation instructions](../docs/INSTALL.md) for MySQL, Redis, and Telegram integration.

Create users with `php artisan crm:create-user <email>`. This prints a generated password once. There is no public registration route.

Run checks with `php artisan test`.
