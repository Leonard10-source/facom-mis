<?php

namespace Tests\Feature;

use App\Models\User;
use Tests\TestCase;

class ExecutiveSummaryTest extends TestCase
{
    public function test_super_admin_can_view_executive_summary(): void
    {
        $user = User::query()->where('email', 'superadmin@facom.org')->firstOrFail();

        $this->actingAs($user)
            ->getJson('/api/v1/executive/summary')
            ->assertOk()
            ->assertJsonStructure([
                'metrics' => [
                    'programs',
                    'finance',
                    'operations',
                    'risks',
                    'procurement',
                    'logistics',
                ],
                'snapshots',
                'exports',
                'health' => [
                    'execution_rate',
                    'risk_pressure',
                    'procurement_pipeline',
                    'stock_alerts',
                ],
            ]);
    }
}
