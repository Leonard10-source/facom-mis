<?php

namespace Tests\Feature;

use App\Models\AuditLog;
use App\Models\User;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;

class SecurityModuleTest extends TestCase
{
    public function test_super_admin_can_view_security_summary(): void
    {
        $user = User::query()->where('email', 'superadmin@facom.org')->firstOrFail();

        $this->actingAs($user)
            ->getJson('/api/v1/audit/summary')
            ->assertOk()
            ->assertJsonStructure([
                'summary' => [
                    'locked_accounts',
                    'failed_logins_24h',
                    'successful_logins_24h',
                    'sensitive_actions',
                    'open_incidents',
                    'critical_incidents',
                    'logs_total',
                    'users_total',
                ],
                'statistics' => [
                    'recent_failed_logins',
                    'locked_accounts',
                    'recent_actions',
                ],
            ]);
    }

    public function test_account_locks_after_five_failed_logins_and_shows_clear_message(): void
    {
        $suffix = uniqid();
        $target = User::query()->create([
            'name' => 'Agent Lockout '.$suffix,
            'email' => 'lockout.'.$suffix.'@facom.org',
            'password' => Hash::make('FacomLocal@2026!'),
            'role' => 'Agent',
            'is_active' => true,
        ]);

        for ($attempt = 1; $attempt <= 4; $attempt++) {
            $this->postJson('/api/login', [
                'email' => $target->email,
                'password' => 'wrong-password',
            ])->assertStatus(422)->assertJsonPath('message', 'Identifiants invalides.');

            $target->refresh();
            $this->assertSame($attempt, (int) $target->failed_login_attempts);
            $this->assertNull($target->locked_at);
        }

        $this->postJson('/api/login', [
            'email' => $target->email,
            'password' => 'wrong-password',
        ])
            ->assertStatus(423)
            ->assertJsonPath('locked', true)
            ->assertJsonPath('message', 'Compte verrouille apres 5 tentatives echouees — contactez l\'administrateur systeme.');

        $target->refresh();
        $this->assertNotNull($target->locked_at);
        $this->assertSame(5, (int) $target->failed_login_attempts);

        $this->postJson('/api/login', [
            'email' => $target->email,
            'password' => 'FacomLocal@2026!',
        ])
            ->assertStatus(423)
            ->assertJsonPath('locked', true)
            ->assertJsonPath('message', 'Compte verrouille — contactez l\'administrateur systeme.');

        $this->assertTrue(
            AuditLog::query()->where('action', 'security.auto_lock')->where('user_id', $target->id)->exists()
        );
    }

    public function test_admin_can_lock_unlock_accounts_and_export_csv(): void
    {
        $admin = User::query()->where('email', 'superadmin@facom.org')->firstOrFail();
        $suffix = uniqid();
        $target = User::query()->create([
            'name' => 'Agent Sec '.$suffix,
            'email' => 'sec.'.$suffix.'@facom.org',
            'password' => Hash::make('FacomLocal@2026!'),
            'role' => 'Agent',
            'is_active' => true,
            'location_id' => $admin->location_id,
        ]);

        $this->actingAs($admin)
            ->postJson("/api/v1/audit/accounts/{$target->id}/lock", [
                'reason' => 'Controle phase 1',
            ])
            ->assertOk()
            ->assertJsonPath('user.locked_reason', 'Controle phase 1');

        $target->refresh();
        $this->assertNotNull($target->locked_at);

        $this->actingAs($admin)
            ->getJson('/api/v1/audit/accounts?locked_only=1')
            ->assertOk()
            ->assertJsonFragment(['email' => $target->email]);

        $this->actingAs($admin)
            ->postJson("/api/v1/audit/accounts/{$target->id}/unlock")
            ->assertOk();

        $target->refresh();
        $this->assertNull($target->locked_at);
        $this->assertSame(0, (int) $target->failed_login_attempts);

        $incident = $this->actingAs($admin)
            ->postJson('/api/v1/audit/incidents', [
                'title' => 'Incident test '.$suffix,
                'severity' => 'high',
                'category' => 'acces',
                'status' => 'open',
                'description' => 'Test phase 1',
                'location_id' => $admin->location_id,
            ])
            ->assertCreated()
            ->json('incident');

        $this->assertNotEmpty($incident['reference'] ?? null);

        $this->actingAs($admin)
            ->getJson('/api/v1/audit/login-logs')
            ->assertOk()
            ->assertJsonStructure(['logs', 'pagination']);

        $this->actingAs($admin)
            ->getJson('/api/v1/audit/action-logs')
            ->assertOk()
            ->assertJsonStructure(['logs', 'pagination']);

        $this->actingAs($admin)
            ->get('/api/v1/audit/exports/login-logs')
            ->assertOk()
            ->assertHeader('content-type', 'text/csv; charset=UTF-8');

        $this->actingAs($admin)
            ->get('/api/v1/audit/exports/accounts')
            ->assertOk()
            ->assertHeader('content-type', 'text/csv; charset=UTF-8');
    }
}
