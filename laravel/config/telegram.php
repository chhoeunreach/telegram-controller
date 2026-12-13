<?php

return [
    'login_url' => env('TELEGRAM_LOGIN_URL', 'http://127.0.0.1:8091'),
    'login_token' => env('TELEGRAM_LOGIN_TOKEN'),
    'setup_user_id' => env('TELEGRAM_SETUP_USER_ID'),
    'env_path' => base_path('../telethon/.env'),
    'media_dir' => env('TELEGRAM_MEDIA_DIR', storage_path('app/private/telegram')),
    'redis_wakeup' => env('TELEGRAM_REDIS_WAKEUP', false),
];
