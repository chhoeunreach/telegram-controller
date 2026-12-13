<?php

namespace Tests\Feature;

use App\Models\{CrmConversation, TelegramAccount, User};
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\{DB, File, Http};
use Tests\TestCase;

class AccountManagementTest extends TestCase
{
    use RefreshDatabase;
    private User $user;
    private TelegramAccount $account;
    private string $media;

    protected function setUp(): void
    {
        parent::setUp();
        config(['telegram.login_token' => 'test-secret']);
        Http::preventStrayRequests();
        $this->media = sys_get_temp_dir().'/telegram-profile-test-'.bin2hex(random_bytes(6));
        config(['telegram.media_dir' => $this->media]);
        $this->user = User::factory()->create();
        $this->account = TelegramAccount::create(['label' => 'Telegram account', 'phone_e164' => '+85512345678', 'status' => 'authorized']);
        $this->account->users()->attach($this->user);
    }

    protected function tearDown(): void
    {
        File::deleteDirectory($this->media);
        parent::tearDown();
    }

    public function test_profile_sync_updates_name_and_serves_a_private_avatar(): void
    {
        $directory = $this->media.'/account_'.$this->account->id;
        UploadedFile::fake()->image('profile.jpg')->move($directory, 'profile.jpg');
        $this->postJson('/crm/worker/'.$this->account->id.'/events', [
            'type' => 'profile', 'telegram_name' => 'Alice Smith', 'telegram_username' => 'alice', 'telegram_user_id' => '12345',
            'profile_photo_path' => 'account_'.$this->account->id.'/profile.jpg',
        ], ['Authorization' => 'Bearer test-secret'])->assertOk();
        $this->assertDatabaseHas('telegram_accounts', ['id' => $this->account->id, 'label' => 'Alice Smith', 'telegram_name' => 'Alice Smith']);
        $data = $this->actingAs($this->user)->getJson('/crm/api/accounts')->assertOk()->assertJsonMissingPath('data.0.profile_photo_path')->json('data.0');
        $this->assertStringStartsWith('/crm/api/accounts/'.$this->account->id.'/photo?v=', $data['profile_photo_url']);
        $this->get($data['profile_photo_url'])->assertOk()->assertHeader('Content-Type', 'image/jpeg');
        $this->actingAs(User::factory()->create())->get($data['profile_photo_url'])->assertNotFound();
    }

    public function test_custom_label_is_preserved_alongside_telegram_name(): void
    {
        $this->account->update(['label' => 'Sales team']);
        $this->account->updateTelegramProfile(['telegram_name' => 'Alice Smith', 'profile_photo_path' => null]);
        $this->assertSame('Sales team', $this->account->fresh()->label);
        $this->assertSame('Alice Smith', $this->account->fresh()->telegram_name);
    }

    public function test_profile_path_cannot_reference_another_account(): void
    {
        $this->postJson('/crm/worker/'.$this->account->id.'/events', [
            'type' => 'profile', 'profile_photo_path' => 'account_999/profile.jpg',
        ], ['Authorization' => 'Bearer test-secret'])->assertUnprocessable();
    }

    public function test_removal_disconnects_last_user_but_preserves_archived_chats(): void
    {
        $chat = CrmConversation::create(['telegram_account_id' => $this->account->id, 'peer_id' => '123']);
        Http::fake(['*/accounts/'.$this->account->id.'/remove' => Http::response(['removed' => true])]);
        $this->actingAs($this->user)->deleteJson('/crm/api/accounts/'.$this->account->id)->assertOk()->assertJsonPath('shared', false);
        $this->assertDatabaseHas('telegram_accounts', ['id' => $this->account->id, 'status' => 'removed', 'phone_e164' => null]);
        $this->assertDatabaseHas('crm_conversations', ['id' => $chat->id]);
        $this->assertDatabaseCount('telegram_account_user', 0);
        $this->getJson('/crm/api/accounts')->assertExactJson(['data' => []]);
    }

    public function test_removing_a_shared_account_keeps_other_users_connected(): void
    {
        $other = User::factory()->create();
        $this->account->users()->attach($other);
        $this->actingAs($this->user)->deleteJson('/crm/api/accounts/'.$this->account->id)->assertOk()->assertJsonPath('shared', true);
        $this->assertDatabaseHas('telegram_account_user', ['telegram_account_id' => $this->account->id, 'user_id' => $other->id]);
        $this->assertDatabaseMissing('telegram_account_user', ['telegram_account_id' => $this->account->id, 'user_id' => $this->user->id]);
        $this->assertSame('authorized', $this->account->fresh()->status);
        Http::assertNothingSent();
    }

    public function test_failed_disconnect_does_not_remove_access(): void
    {
        Http::fake(['*/accounts/'.$this->account->id.'/remove' => Http::response(['message' => 'Unavailable'], 503)]);
        $this->actingAs($this->user)->deleteJson('/crm/api/accounts/'.$this->account->id)->assertStatus(503);
        $this->assertDatabaseHas('telegram_account_user', ['telegram_account_id' => $this->account->id, 'user_id' => $this->user->id]);
    }

    public function test_users_cannot_remove_someone_elses_account(): void
    {
        $this->actingAs(User::factory()->create())->deleteJson('/crm/api/accounts/'.$this->account->id)->assertNotFound();
        Http::assertNothingSent();
    }
}
