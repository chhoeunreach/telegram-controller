<?php

namespace Tests\Feature;

use App\Models\{CrmConversation, TelegramAccount, User};
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Redis;
use Tests\TestCase;

class ReplyQueueTest extends TestCase
{
    use RefreshDatabase;

    private function conversation(User $owner): CrmConversation
    {
        $account = TelegramAccount::create(['label' => 'Sales', 'phone_e164' => '+85512345678']);
        $account->users()->attach($owner);
        return CrmConversation::create(['telegram_account_id' => $account->id, 'peer_id' => '12345']);
    }

    public function test_reply_is_accepted_when_redis_wakeup_is_unavailable(): void
    {
        config(['telegram.redis_wakeup' => true]);
        $user = User::factory()->create();
        $chat = $this->conversation($user);
        Redis::shouldReceive('connection')->once()->andThrow(new \RuntimeException('Redis unavailable'));

        $response = $this->actingAs($user)->postJson("/crm/conversations/{$chat->id}/reply", ['body' => 'Hello'])
            ->assertAccepted()->assertJsonPath('queued', true);

        $this->assertDatabaseHas('crm_outbound_commands', [
            'idempotency_key' => $response->json('command_id'),
            'crm_conversation_id' => $chat->id, 'user_id' => $user->id,
            'body' => 'Hello', 'status' => 'queued',
        ]);
        $this->assertDatabaseCount('crm_outbound_commands', 1);
    }

    public function test_unauthorized_users_cannot_queue_a_reply(): void
    {
        $chat = $this->conversation(User::factory()->create());
        $this->actingAs(User::factory()->create())->postJson("/crm/conversations/{$chat->id}/reply", ['body' => 'Hello'])->assertForbidden();
        $this->assertDatabaseCount('crm_outbound_commands', 0);
    }

    public function test_empty_replies_are_not_queued(): void
    {
        $user = User::factory()->create();
        $chat = $this->conversation($user);
        $this->actingAs($user)->postJson("/crm/conversations/{$chat->id}/reply", ['body' => ''])->assertUnprocessable();
        $this->assertDatabaseCount('crm_outbound_commands', 0);
    }
}
