<?php

namespace Tests\Feature;

use App\Models\{CrmConversation, CrmMessage, TelegramAccount, User};
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\{DB, File, Http};
use Illuminate\Support\Str;
use Tests\TestCase;

class TelegramClientTest extends TestCase
{
    use RefreshDatabase;

    private User $owner;
    private TelegramAccount $account;
    private CrmConversation $chat;
    private string $mediaRoot;

    protected function setUp(): void
    {
        parent::setUp();
        config(['telegram.login_token' => 'worker-test-secret', 'telegram.redis_wakeup' => false]);
        $this->mediaRoot = sys_get_temp_dir().'/telegram-media-test-'.bin2hex(random_bytes(8));
        config(['telegram.media_dir' => $this->mediaRoot]);
        $this->owner = User::factory()->create();
        $this->account = TelegramAccount::create(['label' => 'Sales', 'phone_e164' => '+85512345678', 'status' => 'authorized']);
        $this->account->users()->attach($this->owner);
        $this->chat = CrmConversation::create(['telegram_account_id' => $this->account->id, 'peer_id' => '-100123', 'title' => 'Sales group', 'peer_type' => 'group']);
    }

    protected function tearDown(): void
    {
        File::deleteDirectory($this->mediaRoot);
        parent::tearDown();
    }

    private function ingest(array $event)
    {
        return $this->postJson('/crm/worker/'.$this->account->id.'/events', $event, ['Authorization' => 'Bearer worker-test-secret']);
    }

    private function message(int $id, array $data = []): array
    {
        return [...['type' => 'message', 'peer_id' => '-100123', 'message_id' => $id, 'body' => 'Hello', 'date' => '2026-10-31T04:00:00Z', 'outgoing' => false], ...$data];
    }

    public function test_worker_api_rejects_browser_sessions_without_a_service_token(): void
    {
        $this->actingAs($this->owner)->postJson('/crm/worker/'.$this->account->id.'/events', ['type' => 'heartbeat'])->assertUnauthorized();
        $this->ingest(['type' => 'heartbeat'])->assertOk();
        $this->assertDatabaseHas('telegram_accounts', ['id' => $this->account->id, 'status' => 'online']);
    }

    public function test_groups_edits_history_and_deletions_are_idempotent(): void
    {
        $this->ingest(['type' => 'dialog', 'peer_id' => '-100123', 'title' => 'Team group', 'peer_type' => 'group', 'read_only' => false])->assertOk();
        $this->ingest($this->message(100, ['body' => 'Edited message', 'edited_at' => '2026-10-31T05:00:00Z', 'sender_name' => 'Alice']))->assertOk();
        $this->ingest($this->message(100, ['body' => 'Stale history copy']))->assertOk();
        $this->ingest(['type' => 'deleted', 'peer_id' => '-100123', 'message_ids' => [100]])->assertOk();
        $this->ingest($this->message(100))->assertOk();
        $this->assertDatabaseCount('crm_messages', 1);
        $this->assertDatabaseHas('crm_messages', ['body' => 'Edited message', 'is_deleted' => true, 'sender_name' => 'Alice']);
        $this->assertDatabaseHas('crm_conversations', ['id' => $this->chat->id, 'title' => 'Team group', 'peer_type' => 'group']);
    }

    public function test_history_import_preserves_conversation_order_and_numeric_paging(): void
    {
        $this->ingest($this->message(100))->assertOk();
        $this->ingest($this->message(2, ['date' => '2026-10-01T04:00:00Z']))->assertOk();
        $this->ingest($this->message(10, ['date' => '2026-10-02T04:00:00Z']))->assertOk();
        $response = $this->actingAs($this->owner)->getJson('/crm/conversations/'.$this->chat->id)->assertOk();
        $this->assertSame(['2', '10', '100'], array_column($response->json('messages'), 'telegram_message_id'));
        $this->getJson('/crm/conversations/'.$this->chat->id.'?before=10')->assertOk()->assertJsonCount(1, 'messages')->assertJsonPath('messages.0.telegram_message_id', '2');
        $this->assertSame('2026-10-31 04:00:00', $this->chat->fresh()->last_message_at);
    }

    public function test_contacts_and_contact_messages_are_account_scoped(): void
    {
        $this->ingest(['type' => 'contacts', 'contacts' => [['peer_id' => '555', 'name' => 'Alice', 'username' => 'alice', 'phone' => '85512345']]])->assertOk();
        $contact = DB::table('telegram_contacts')->first();
        $this->actingAs(User::factory()->create())->getJson('/crm/api/contacts')->assertOk()->assertJsonCount(0, 'data');
        $this->postJson('/crm/api/contacts/'.$contact->id.'/open')->assertNotFound();
        $this->actingAs($this->owner)->getJson('/crm/api/contacts?q=Alice')->assertOk()->assertJsonCount(1, 'data');
        $this->postJson('/crm/api/contacts/'.$contact->id.'/open')->assertOk()->assertJsonPath('conversation.peer_id', '555');
    }

    public function test_media_is_private_and_upload_queue_is_idempotent(): void
    {
        $id = Str::uuid()->toString();
        $this->actingAs($this->owner)->post('/crm/conversations/'.$this->chat->id.'/media', ['file' => UploadedFile::fake()->create('notes.txt', 1, 'text/plain'), 'body' => 'Notes', 'client_id' => $id], ['Accept' => 'application/json'])->assertAccepted();
        $this->post('/crm/conversations/'.$this->chat->id.'/media', ['file' => UploadedFile::fake()->create('notes.txt', 1), 'client_id' => $id], ['Accept' => 'application/json'])->assertAccepted();
        $this->assertDatabaseCount('crm_outbound_commands', 1);
        $payload = json_decode(DB::table('crm_outbound_commands')->first()->payload, true);
        $this->ingest($this->message(42, ['media_path' => $payload['media_path'], 'media_name' => 'notes.txt', 'media_mime' => 'text/plain', 'media_state' => 'available']))->assertOk();
        $message = CrmMessage::first();
        $this->get('/crm/messages/'.$message->id.'/media')->assertOk()->assertHeader('X-Content-Type-Options', 'nosniff');
        $this->getJson('/crm/conversations/'.$this->chat->id)->assertJsonMissingPath('messages.0.media_path');
        $this->actingAs(User::factory()->create())->get('/crm/messages/'.$message->id.'/media')->assertNotFound();
    }

    public function test_media_paths_cannot_escape_the_account_directory(): void
    {
        $this->ingest($this->message(1, ['media_path' => '../../.env']))->assertUnprocessable();
        $this->ingest($this->message(1, ['media_path' => 'account_999/'.str_repeat('a', 32).'.bin']))->assertUnprocessable();
        $this->assertDatabaseCount('crm_messages', 0);
    }

    public function test_read_only_channels_reject_messages_and_attachments(): void
    {
        $this->chat->update(['peer_type' => 'channel', 'read_only' => true]);
        $this->actingAs($this->owner)->postJson('/crm/conversations/'.$this->chat->id.'/reply', ['body' => 'Hello'])->assertForbidden();
        $this->post('/crm/conversations/'.$this->chat->id.'/media', ['file' => UploadedFile::fake()->create('file.txt', 1), 'client_id' => Str::uuid()->toString()], ['Accept' => 'application/json'])->assertForbidden();
        $this->assertDatabaseCount('crm_outbound_commands', 0);
    }

    public function test_commands_are_claimed_once_and_completion_is_account_scoped(): void
    {
        $uuid = Str::uuid()->toString();
        $this->actingAs($this->owner)->postJson('/crm/conversations/'.$this->chat->id.'/reply', ['body' => 'Hello', 'client_id' => $uuid])->assertAccepted();
        $this->postJson('/crm/conversations/'.$this->chat->id.'/reply', ['body' => 'Hello', 'client_id' => $uuid])->assertAccepted();
        $this->assertDatabaseCount('crm_outbound_commands', 1);
        $headers = ['Authorization' => 'Bearer worker-test-secret'];
        $prefix = '/crm/worker/'.$this->account->id;
        $row = $this->postJson($prefix.'/claim', [], $headers)->assertOk()->json('command');
        $this->postJson($prefix.'/claim', [], $headers)->assertOk()->assertJsonPath('command', null);
        $this->postJson('/crm/worker/999/commands/'.$row['id'], ['status' => 'sent'], $headers)->assertNotFound();
        $this->postJson($prefix.'/commands/'.$row['id'], ['status' => 'sent', 'telegram_message_id' => '10'], $headers)->assertOk();
        $this->assertDatabaseHas('crm_outbound_commands', ['id' => $row['id'], 'status' => 'sent']);
    }

    public function test_history_requests_reuse_pending_job_and_use_oldest_message(): void
    {
        $this->ingest($this->message(15))->assertOk();
        $this->ingest($this->message(3))->assertOk();
        $this->actingAs($this->owner);
        $one = $this->postJson('/crm/conversations/'.$this->chat->id.'/history')->assertAccepted()->json('command_id');
        $two = $this->postJson('/crm/conversations/'.$this->chat->id.'/history')->assertAccepted()->json('command_id');
        $this->assertSame($one, $two);
        $this->assertSame(3, json_decode(DB::table('crm_outbound_commands')->first()->payload, true)['before']);
    }

    public function test_revoked_sessions_become_available_for_sign_in_again(): void
    {
        Http::fake(['*/workers/'.$this->account->id.'/status' => Http::response(['state' => 'unauthorized'])]);
        $this->actingAs($this->owner)->postJson('/crm/api/accounts/'.$this->account->id.'/worker/status')->assertOk()->assertJsonPath('state', 'unauthorized');
        $this->assertDatabaseHas('telegram_accounts', ['id' => $this->account->id, 'status' => 'pending', 'last_seen_at' => null]);
    }
}
