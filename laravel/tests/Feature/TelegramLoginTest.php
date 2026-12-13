<?php

namespace Tests\Feature;

use App\Models\{TelegramAccount, User};
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

class TelegramLoginTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        config(['telegram.login_token' => 'test-server-secret', 'telegram.login_url' => 'http://127.0.0.1:8091']);
        Http::preventStrayRequests();
    }

    private function fakeBridge(array $overrides = []): void
    {
        Http::fake($overrides + [
            '*/health' => Http::response(['configured' => true]),
            '*/flows' => Http::response(['flow_id' => 'private-flow-token', 'state' => 'code', 'expires_at' => time() + 300]),
        ]);
    }

    public function test_guests_cannot_start_telegram_login(): void
    {
        $this->postJson('/crm/api/telegram-login', [])->assertUnauthorized();
        $this->getJson('/crm/api/telegram-login/configuration')->assertUnauthorized();
        $this->postJson('/crm/api/telegram-login/configuration', [])->assertUnauthorized();
        Http::assertNothingSent();
    }

    public function test_missing_credentials_do_not_create_an_account(): void
    {
        $this->fakeBridge(['*/health' => Http::response(['configured' => false])]);
        $this->actingAs(User::factory()->create())->postJson('/crm/api/telegram-login', [
            'label' => 'Sales', 'method' => 'qr',
        ])->assertStatus(503)->assertJsonPath('message', 'Add your Telegram API ID and API hash to telethon/.env, then check setup again.');
        $this->assertDatabaseCount('telegram_accounts', 0);
    }

    public function test_phone_login_creates_an_owned_account_without_exposing_internal_token(): void
    {
        $this->fakeBridge();
        $user = User::factory()->create();
        $result = $this->actingAs($user)->postJson('/crm/api/telegram-login', [
            'label' => 'Sales', 'method' => 'phone', 'phone' => '+85512345678',
        ])->assertOk()->assertJsonPath('state', 'code')->assertJsonMissingPath('flow_id');
        $this->assertDatabaseHas('telegram_account_user', ['user_id' => $user->id, 'telegram_account_id' => $result->json('account_id')]);
        Http::assertSent(fn ($request) => $request->hasHeader('Authorization', 'Bearer test-server-secret'));
    }

    public function test_qr_login_allows_unknown_phone_and_completes_with_telegram_identity(): void
    {
        $this->fakeBridge([
            '*/flows' => Http::response(['flow_id' => 'private-flow-token', 'state' => 'qr', 'qr_image' => 'data:image/svg+xml;base64,PHN2Zy8+', 'expires_at' => time() + 300]),
            '*/flows/private-flow-token/status' => Http::response(['state' => 'authorized', 'phone' => '+85512345678']),
        ]);
        $this->actingAs(User::factory()->create());
        $response = $this->postJson('/crm/api/telegram-login', ['label' => 'Support', 'method' => 'qr'])->assertOk();
        $id = $response->json('account_id');
        $this->assertDatabaseHas('telegram_accounts', ['id' => $id, 'phone_e164' => null, 'status' => 'pending']);
        $this->postJson("/crm/api/accounts/$id/login/status")->assertOk()->assertJsonPath('state', 'authorized');
        $this->assertDatabaseHas('telegram_accounts', ['id' => $id, 'phone_e164' => '+85512345678', 'status' => 'authorized']);
    }

    public function test_other_users_cannot_verify_or_reuse_an_account(): void
    {
        $account = TelegramAccount::create(['label' => 'Private', 'phone_e164' => '+85512345678']);
        $owner = User::factory()->create();
        $account->users()->attach($owner);
        $this->actingAs(User::factory()->create())->postJson("/crm/api/accounts/{$account->id}/login/code", ['code' => '12345'])->assertNotFound();
        Http::assertNothingSent();
    }

    public function test_qr_login_can_start_without_an_account_name(): void
    {
        $this->fakeBridge();
        $this->actingAs(User::factory()->create())->postJson('/crm/api/telegram-login', ['method' => 'qr'])
            ->assertOk();
        $this->assertDatabaseHas('telegram_accounts', ['label' => 'Telegram account', 'phone_e164' => null]);
    }

    public function test_qr_reopening_reuses_the_draft_and_active_flow(): void
    {
        $this->fakeBridge([
            '*/flows' => Http::response(['flow_id' => 'private-flow-token', 'state' => 'qr', 'qr_image' => 'data:image/svg+xml;base64,PHN2Zy8+', 'expires_at' => time() + 300]),
            '*/flows/private-flow-token/status' => Http::response(['state' => 'qr', 'qr_image' => 'data:image/svg+xml;base64,PHN2Zy8+', 'expires_at' => time() + 300]),
        ]);
        $this->actingAs(User::factory()->create());
        $first = $this->postJson('/crm/api/telegram-login', ['method' => 'qr'])->assertOk()->json('account_id');
        $second = $this->postJson('/crm/api/telegram-login', ['method' => 'qr'])->assertOk()->json('account_id');
        $this->assertSame($first, $second);
        $this->assertDatabaseCount('telegram_accounts', 1);
        Http::assertSentCount(4); // two health checks, one start, one status check
    }

    public function test_failed_qr_generation_retries_reuse_an_existing_draft(): void
    {
        $this->fakeBridge(['*/flows' => Http::response(['message' => 'Telegram unavailable'], 502)]);
        $this->actingAs(User::factory()->create());
        $this->postJson('/crm/api/telegram-login', ['method' => 'qr'])->assertStatus(502);
        $this->postJson('/crm/api/telegram-login', ['method' => 'qr'])->assertStatus(502);
        $this->assertDatabaseCount('telegram_accounts', 1);
    }

    public function test_only_the_configured_administrator_can_save_credentials(): void
    {
        config(['telegram.setup_user_id' => 9999]);
        $this->actingAs(User::factory()->create())->postJson('/crm/api/telegram-login/configuration', [
            'api_id' => '12345', 'api_hash' => str_repeat('a', 32),
        ])->assertForbidden();
        Http::assertNothingSent();
    }

    public function test_administrator_can_save_credentials_without_exposing_the_hash(): void
    {
        $path = tempnam(sys_get_temp_dir(), 'telegram-setup-test-');
        try {
            file_put_contents($path, "TELEGRAM_API_ID=old\nTELEGRAM_API_HASH=old\nTELEGRAM_LOGIN_TOKEN=preserved-token\nSESSION_DIR=./private_sessions\n");
            $user = User::factory()->create();
            config(['telegram.setup_user_id' => $user->id, 'telegram.env_path' => $path]);
            $this->actingAs($user)->postJson('/crm/api/telegram-login/configuration', [
                'api_id' => '12345', 'api_hash' => str_repeat('a', 32),
            ])->assertOk()->assertExactJson(['saved' => true])->assertHeader('Cache-Control', 'no-store, private');
            $contents = file_get_contents($path);
            $this->assertStringContainsString("TELEGRAM_API_ID=12345\n", $contents);
            $this->assertStringContainsString('TELEGRAM_API_HASH='.str_repeat('a', 32), $contents);
            $this->assertStringContainsString('TELEGRAM_LOGIN_TOKEN=preserved-token', $contents);
            $this->assertStringContainsString('SESSION_DIR=./private_sessions', $contents);
        } finally {
            unlink($path);
        }
    }

    public function test_invalid_credentials_cannot_be_written(): void
    {
        $path = tempnam(sys_get_temp_dir(), 'telegram-setup-test-');
        try {
            file_put_contents($path, 'unchanged');
            $user = User::factory()->create();
            config(['telegram.setup_user_id' => $user->id, 'telegram.env_path' => $path]);
            $this->actingAs($user)->postJson('/crm/api/telegram-login/configuration', [
                'api_id' => "123\nINJECTED=value", 'api_hash' => 'invalid',
            ])->assertUnprocessable()->assertJsonValidationErrors(['api_id', 'api_hash']);
            $this->assertSame('unchanged', file_get_contents($path));
        } finally {
            unlink($path);
        }
    }

    public function test_two_step_password_and_cancel_stay_scoped_to_current_flow(): void
    {
        $this->fakeBridge([
            '*/flows/private-flow-token/code' => Http::response(['state' => 'password', 'expires_at' => time() + 300]),
            '*/flows/private-flow-token/cancel' => Http::response(['state' => 'cancelled']),
        ]);
        $this->actingAs(User::factory()->create());
        $id = $this->postJson('/crm/api/telegram-login', ['label' => 'Sales', 'method' => 'phone', 'phone' => '+85512345678'])->json('account_id');
        $this->postJson("/crm/api/accounts/$id/login/code", ['code' => '12345'])->assertOk()->assertJsonPath('state', 'password')->assertJsonMissingPath('code');
        $this->postJson("/crm/api/accounts/$id/login/cancel")->assertOk();
        $this->postJson("/crm/api/accounts/$id/login/cancel")->assertOk()->assertJsonPath('state', 'cancelled');
        $this->postJson("/crm/api/accounts/$id/login/password", ['password' => 'secret'])->assertStatus(410);
    }
}
