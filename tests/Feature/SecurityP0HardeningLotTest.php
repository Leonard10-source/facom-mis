<?php

namespace Tests\Feature;

use App\Models\Project;
use App\Models\User;
use App\Support\Totp;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;

class SecurityP0HardeningLotTest extends TestCase
{
    public function test_registry_update_cannot_forge_workflow_status(): void
    {
        $admin = User::query()->where('email', 'superadmin@facom.org')->firstOrFail();
        $project = Project::query()->create([
            'code' => 'PRJ-REG-'.uniqid(),
            'title' => 'Projet registre',
            'location_id' => $admin->location_id,
            'currency' => 'USD',
            'status' => 'active',
            'workflow_status' => 'draft',
            'progress' => 5,
        ]);

        $this->actingAs($admin)
            ->putJson("/api/v1/registry/projects/{$project->id}", [
                'title' => 'Projet registre maj',
                'workflow_status' => 'approved',
                'status' => 'approved',
            ])
            ->assertOk()
            ->assertJsonPath('record.title', 'Projet registre maj')
            ->assertJsonPath('record.workflow_status', 'draft');

        $project->refresh();
        $this->assertSame('draft', $project->workflow_status);
    }

    public function test_password_change_gate_blocks_api_when_enforced(): void
    {
        config(['facom_security.password.enforce_change' => true]);

        $admin = User::query()->where('email', 'superadmin@facom.org')->firstOrFail();
        $user = User::query()->create([
            'name' => 'Expire Gate',
            'email' => 'expire.'.uniqid().'@facom.org',
            'password' => Hash::make('FacomLocal@2026!'),
            'role' => 'Agent',
            'is_active' => true,
            'location_id' => $admin->location_id,
            'must_change_password' => true,
            'password_changed_at' => now()->subYear(),
        ]);

        $this->actingAs($user)
            ->getJson('/api/v1/dashboard')
            ->assertForbidden()
            ->assertJsonPath('security_gate', 'password_change');

        $this->actingAs($user)
            ->getJson('/api/me')
            ->assertOk();
    }

    public function test_mfa_setup_gate_blocks_api_when_enforced_for_admin(): void
    {
        config([
            'facom_security.mfa.enforce' => true,
            'facom_security.password.enforce_change' => false,
        ]);

        $admin = User::query()->where('email', 'superadmin@facom.org')->firstOrFail();
        $user = User::query()->create([
            'name' => 'Admin Gate',
            'email' => 'admin.gate.'.uniqid().'@facom.org',
            'password' => Hash::make('FacomLocal@2026!'),
            'role' => 'Admin',
            'is_active' => true,
            'location_id' => $admin->location_id,
            'mfa_enabled' => false,
            'must_change_password' => false,
            'password_changed_at' => now(),
        ]);

        $this->actingAs($user)
            ->getJson('/api/v1/dashboard')
            ->assertForbidden()
            ->assertJsonPath('security_gate', 'mfa_setup');

        $this->actingAs($user)
            ->postJson('/api/mfa/setup')
            ->assertOk()
            ->assertJsonStructure(['secret', 'otpauth_url']);
    }

    public function test_mfa_failures_count_toward_lockout(): void
    {
        $secret = Totp::generateSecret();
        $user = User::query()->create([
            'name' => 'MFA Lock',
            'email' => 'mfa.lock.'.uniqid().'@facom.org',
            'password' => Hash::make('FacomLocal@2026!'),
            'role' => 'Admin',
            'is_active' => true,
            'mfa_enabled' => true,
            'mfa_confirmed_at' => now(),
        ]);
        $user->setMfaSecretPlain($secret);
        $user->save();

        $this->postJson('/api/login', [
            'email' => $user->email,
            'password' => 'FacomLocal@2026!',
        ])->assertOk()->assertJsonPath('mfa_required', true);

        for ($i = 1; $i <= 4; $i++) {
            $this->postJson('/api/login/mfa', ['code' => '000000'])->assertStatus(422);
        }

        $this->postJson('/api/login/mfa', ['code' => '000000'])
            ->assertStatus(423)
            ->assertJsonPath('locked', true);

        $user->refresh();
        $this->assertNotNull($user->locked_at);
    }
}
