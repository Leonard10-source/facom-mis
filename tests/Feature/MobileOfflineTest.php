<?php

namespace Tests\Feature;

use App\Models\User;
use Tests\TestCase;

class MobileOfflineTest extends TestCase
{
    public function test_super_admin_can_view_mobile_summary(): void
    {
        $user = User::query()->where('email', 'superadmin@facom.org')->firstOrFail();

        $this->actingAs($user)
            ->getJson('/api/v1/mobile/summary')
            ->assertOk()
            ->assertJsonStructure([
                'devices',
                'packages',
                'sync_logs',
                'summary' => [
                    'devices_total',
                    'active_devices',
                    'packages_ready',
                    'sync_failures',
                    'conflicts_total',
                ],
            ]);
    }

    public function test_user_can_pull_offline_payload(): void
    {
        $user = User::query()->where('email', 'superadmin@facom.org')->firstOrFail();

        $this->actingAs($user)
            ->postJson('/api/v1/mobile/pull', ['module_key' => 'projects'])
            ->assertOk()
            ->assertJsonStructure([
                'payload' => ['projects'],
                'sync_log',
            ]);
    }
}
