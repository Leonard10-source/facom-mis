<?php

namespace Tests\Feature;

use App\Models\User;
use Tests\TestCase;

class RisksSummaryTest extends TestCase
{
    public function test_super_admin_can_view_risks_summary(): void
    {
        $user = User::query()->where('email', 'superadmin@facom.org')->firstOrFail();

        $this->actingAs($user)
            ->getJson('/api/v1/risks/summary')
            ->assertOk()
            ->assertJsonStructure([
                'risks',
                'mitigations',
                'controls',
                'summary' => [
                    'risks_total',
                    'high_risks',
                    'open_risks',
                    'overdue_mitigations',
                    'failed_controls',
                ],
            ]);
    }
}
