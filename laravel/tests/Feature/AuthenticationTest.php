<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class AuthenticationTest extends TestCase
{
    use RefreshDatabase;

    public function test_guests_can_view_login_but_cannot_access_crm_data(): void
    {
        $this->get('/login')->assertOk()->assertSee('Sign in');
        $this->getJson('/crm/api/accounts')->assertUnauthorized();
        $this->get('/crm')->assertRedirect('/login');
    }

    public function test_valid_login_grants_access_and_logout_revokes_it(): void
    {
        $user = User::factory()->create();

        $this->post('/login', ['email' => $user->email, 'password' => 'password'])
            ->assertRedirect('/')->assertHeader('Location', '/');
        $this->assertAuthenticatedAs($user);
        $this->getJson('/crm/api/accounts')->assertOk()->assertExactJson(['data' => []]);
        $this->getJson('/crm/api/conversations')->assertOk()->assertExactJson(['data' => []]);

        $this->post('/logout')->assertRedirect('/login');
        $this->assertGuest();
    }

    public function test_invalid_login_is_rejected(): void
    {
        $user = User::factory()->create();

        $this->from('/login')->post('/login', [
            'email' => $user->email,
            'password' => 'incorrect-password',
        ])->assertRedirect('/login')->assertSessionHasErrors('email');

        $this->assertGuest();
    }
}
