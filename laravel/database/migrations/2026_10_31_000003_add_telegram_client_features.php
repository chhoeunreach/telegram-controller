<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        Schema::table('crm_conversations', function (Blueprint $t) {
            $t->string('peer_type')->default('private');
            $t->boolean('read_only')->default(false);
            $t->boolean('history_complete')->default(false);
        });
        Schema::table('crm_messages', function (Blueprint $t) {
            $t->string('sender_name')->nullable();
            $t->string('media_path')->nullable();
            $t->string('media_name')->nullable();
            $t->string('media_mime')->nullable();
            $t->unsignedBigInteger('media_size')->nullable();
            $t->string('media_state')->nullable();
        });
        Schema::table('crm_outbound_commands', function (Blueprint $t) {
            $t->string('kind')->default('send_message');
            $t->json('payload')->nullable();
        });
        Schema::create('telegram_contacts', function (Blueprint $t) {
            $t->id();
            $t->foreignId('telegram_account_id')->constrained()->cascadeOnDelete();
            $t->string('peer_id', 64);
            $t->string('name');
            $t->string('username')->nullable();
            $t->string('phone')->nullable();
            $t->timestamps();
            $t->unique(['telegram_account_id', 'peer_id']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('telegram_contacts');
        Schema::table('crm_outbound_commands', fn (Blueprint $t) => $t->dropColumn(['kind', 'payload']));
        Schema::table('crm_messages', fn (Blueprint $t) => $t->dropColumn(['sender_name', 'media_path', 'media_name', 'media_mime', 'media_size', 'media_state']));
        Schema::table('crm_conversations', fn (Blueprint $t) => $t->dropColumn(['peer_type', 'read_only', 'history_complete']));
    }
};
