<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        Schema::table('telegram_accounts', fn (Blueprint $table) => $table->string('phone_e164')->nullable()->change());
    }

    public function down(): void
    {
        if (\Illuminate\Support\Facades\DB::table('telegram_accounts')->whereNull('phone_e164')->exists()) {
            throw new RuntimeException('Remove unfinished QR accounts before reverting this migration.');
        }
        Schema::table('telegram_accounts', fn (Blueprint $table) => $table->string('phone_e164')->nullable(false)->change());
    }
};
