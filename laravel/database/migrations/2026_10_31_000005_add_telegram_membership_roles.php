<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        Schema::table('crm_conversations', function (Blueprint $t) {
            $t->boolean('is_owner')->default(false);
            $t->boolean('is_member')->default(true);
        });
    }
    public function down(): void
    {
        Schema::table('crm_conversations', fn (Blueprint $t) => $t->dropColumn(['is_owner', 'is_member']));
    }
};
