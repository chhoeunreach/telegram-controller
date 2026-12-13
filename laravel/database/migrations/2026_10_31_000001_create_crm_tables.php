<?php
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;
return new class extends Migration {
 public function up(): void {
  Schema::create('telegram_accounts', function(Blueprint $t){$t->id();$t->string('label');$t->string('phone_e164')->unique();$t->string('status')->default('pending');$t->timestamp('last_seen_at')->nullable();$t->timestamps();});
  Schema::create('telegram_account_user',function(Blueprint $t){$t->id();$t->foreignId('telegram_account_id')->constrained()->cascadeOnDelete();$t->foreignId('user_id')->constrained()->cascadeOnDelete();$t->unique(['telegram_account_id','user_id']);});
  Schema::create('crm_customers',function(Blueprint $t){$t->id();$t->string('name')->nullable();$t->string('phone')->nullable();$t->text('notes')->nullable();$t->timestamps();});
  Schema::create('crm_conversations',function(Blueprint $t){$t->id();$t->foreignId('telegram_account_id')->constrained()->cascadeOnDelete();$t->string('peer_id',64);$t->foreignId('crm_customer_id')->nullable()->constrained('crm_customers')->nullOnDelete();$t->foreignId('assigned_user_id')->nullable()->constrained('users')->nullOnDelete();$t->string('title')->nullable();$t->timestamp('last_message_at')->nullable();$t->timestamps();$t->unique(['telegram_account_id','peer_id']);$t->index('last_message_at');});
  Schema::create('crm_messages',function(Blueprint $t){$t->id();$t->foreignId('crm_conversation_id')->constrained()->cascadeOnDelete();$t->string('telegram_message_id',64);$t->boolean('outgoing')->default(false);$t->longText('body')->nullable();$t->boolean('is_deleted')->default(false);$t->timestamp('telegram_date')->nullable();$t->timestamp('edited_at')->nullable();$t->timestamps();$t->unique(['crm_conversation_id','telegram_message_id']);});
  Schema::create('crm_message_events',function(Blueprint $t){$t->id();$t->foreignId('crm_message_id')->nullable()->constrained()->nullOnDelete();$t->foreignId('telegram_account_id')->constrained()->cascadeOnDelete();$t->string('event_type');$t->json('payload');$t->timestamps();});
  Schema::create('crm_outbound_commands',function(Blueprint $t){$t->id();$t->uuid('idempotency_key')->unique();$t->foreignId('crm_conversation_id')->constrained()->cascadeOnDelete();$t->foreignId('user_id')->constrained();$t->longText('body');$t->string('status')->default('queued');$t->string('telegram_message_id')->nullable();$t->text('error')->nullable();$t->timestamps();});
 }
 public function down(): void {foreach(['crm_outbound_commands','crm_message_events','crm_messages','crm_conversations','crm_customers','telegram_account_user','telegram_accounts'] as $t) Schema::dropIfExists($t);}
};
