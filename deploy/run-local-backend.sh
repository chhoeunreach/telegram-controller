#!/usr/bin/env bash
set -euo pipefail
cd -- "$(dirname -- "${BASH_SOURCE[0]}")/../laravel/public"
exec php -d upload_max_filesize=20M -d post_max_size=24M -S "127.0.0.1:${CRM_PORT:-8000}" ../vendor/laravel/framework/src/Illuminate/Foundation/resources/server.php
