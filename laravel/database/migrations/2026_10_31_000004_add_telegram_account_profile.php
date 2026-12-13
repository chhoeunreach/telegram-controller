<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        Schema::table('telegram_accounts', function (Blueprint $t) {
            $t->string('telegram_name')->nullable();
            $t->string('telegram_username')->nullable();
            $t->string('telegram_user_id', 64)->nullable();
            $t->string('profile_photo_path')->nullable();
            $t->timestamp('profile_updated_at')->nullable();
        });
    }
    public function down(): void
    {
        Schema::table('telegram_accounts', fn (Blueprint $t) => $t->dropColumn(['telegram_name', 'telegram_username', 'telegram_user_id', 'profile_photo_path', 'profile_updated_at']));
    }
};
