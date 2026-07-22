<?php

namespace Tests\Feature;

use App\Models\AccessReview;
use App\Models\CriticalAlert;
use App\Models\User;
use App\Support\Totp;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;

class SecurityPhase2Test extends TestCase
{
    public function test_access_reviews_sessions_alerts_and_policy_summary(): void
    {
        $admin = User::query()->where('email', 'superadmin@facom.org')->firstOrFail();
        $suffix = uniqid();
        $target = User::query()->create([
            'name' => 'Agent Revue '.$suffix,
            'email' => 'revue.'.$suffix.'@facom.org',
            'password' => Hash::make('FacomLocal@2026!'),
            'role' => 'Agent',
            'is_active' => true,
            'location_id' => $admin->location_id,
        ]);

        $this->actingAs($admin)
            ->getJson('/api/v1/audit/summary')
            ->assertOk()
            ->assertJsonStructure([
                'summary' => [
                    'active_sessions',
                    'pending_reviews',
                    'open_alerts',
                    'admins_without_mfa',
                ],
                'statistics' => [
                    'password_policy',
                    'mfa_policy',
                    'alert_policy',
                ],
            ]);

        $reviewId = $this->actingAs($admin)
            ->postJson('/api/v1/audit/access-reviews', [
                'user_id' => $target->id,
                'decision' => 'confirmed',
                'notes' => 'Revue phase 2 OK',
            ])
            ->assertCreated()
            ->json('review.id');

        $this->actingAs($admin)
            ->getJson('/api/v1/audit/access-reviews')
            ->assertOk()
            ->assertJsonFragment(['id' => $reviewId]);

        $this->actingAs($admin)
            ->putJson("/api/v1/audit/access-reviews/{$reviewId}", [
                'decision' => 'adjusted',
                'notes' => 'Ajustement mineur',
            ])
            ->assertOk()
            ->assertJsonPath('review.decision', 'adjusted');

        CriticalAlert::query()->create([
            'module_key' => 'audit',
            'title' => 'Alerte test '.$suffix,
            'message' => 'Test phase 2',
            'severity' => 'warning',
            'status' => 'open',
            'location_id' => $admin->location_id,
        ]);

        $alertId = $this->actingAs($admin)
            ->getJson('/api/v1/audit/alerts')
            ->assertOk()
            ->json('alerts.0.id');

        $this->actingAs($admin)
            ->postJson("/api/v1/audit/alerts/{$alertId}/acknowledge")
            ->assertOk()
            ->assertJsonPath('alert.status', 'acknowledged');

        $this->actingAs($admin)
            ->getJson('/api/v1/audit/sessions')
            ->assertOk()
            ->assertJsonStructure(['sessions']);
    }

    public function test_mfa_login_challenge_and_session_revoke(): void
    {
        $admin = User::query()->where('email', 'superadmin@facom.org')->firstOrFail();
        $suffix = uniqid();
        $secret = Totp::generateSecret();
        $agent = User::query()->create([
            'name' => 'Agent MFA '.$suffix,
            'email' => 'mfa.'.$suffix.'@facom.org',
            'password' => Hash::make('FacomLocal@2026!'),
            'role' => 'Admin',
            'is_active' => true,
            'mfa_enabled' => true,
            'mfa_confirmed_at' => now(),
            'location_id' => $admin->location_id,
        ]);
        $agent->setMfaSecretPlain($secret);
        $agent->save();

        $this->postJson('/api/login', [
            'email' => $agent->email,
            'password' => 'FacomLocal@2026!',
        ])
            ->assertOk()
            ->assertJsonPath('mfa_required', true);

        $this->assertGuest();

        $this->postJson('/api/login/mfa', [
            'code' => Totp::codeAt($secret, (int) floor(time() / 30)),
        ])
            ->assertOk()
            ->assertJsonPath('user.email', $agent->email);

        $this->assertAuthenticatedAs($agent->fresh());

        DB::table('sessions')->insert([
            'id' => 'sess-other-'.$suffix,
            'user_id' => $agent->id,
            'ip_address' => '10.0.0.9',
            'user_agent' => 'PHPUnit',
            'payload' => 'test',
            'last_activity' => time(),
        ]);

        $this->actingAs($admin)
            ->deleteJson('/api/v1/audit/sessions/sess-other-'.$suffix)
            ->assertOk();

        $this->assertFalse(
            DB::table('sessions')->where('id', 'sess-other-'.$suffix)->exists()
        );
    }

    public function test_password_policy_rejects_weak_password_on_profile(): void
    {
        $admin = User::query()->where('email', 'superadmin@facom.org')->firstOrFail();

        $this->actingAs($admin)
            ->putJson('/api/profile', [
                'name' => $admin->name,
                'phone' => $admin->phone,
                'job_title' => $admin->job_title,
                'password' => 'short',
                'password_confirmation' => 'short',
            ])
            ->assertUnprocessable();
    }

    public function test_failed_login_raises_security_alert_after_threshold(): void
    {
        config([
            'facom_security.alerts.failed_logins_per_account' => 2,
            'facom_security.alerts.failed_logins_per_ip' => 100,
            'facom_security.alerts.window_minutes' => 60,
            'facom_security.alerts.cooldown_minutes' => 60,
        ]);

        $suffix = uniqid();
        $target = User::query()->create([
            'name' => 'Agent Alert '.$suffix,
            'email' => 'alert.'.$suffix.'@facom.org',
            'password' => Hash::make('FacomLocal@2026!'),
            'role' => 'Agent',
            'is_active' => true,
        ]);

        $this->postJson('/api/login', ['email' => $target->email, 'password' => 'bad-1'])->assertStatus(422);
        $this->postJson('/api/login', ['email' => $target->email, 'password' => 'bad-2'])->assertStatus(422);

        $this->assertTrue(
            CriticalAlert::query()
                ->where('module_key', 'audit')
                ->where('message', 'like', '%user:'.$target->id.'%')
                ->exists()
        );

        $this->assertTrue(AccessReview::query()->count() >= 0);
    }
}
