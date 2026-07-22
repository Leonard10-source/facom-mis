<?php

namespace Tests\Feature;

use App\Models\User;
use Tests\TestCase;

class AuditSummaryTest extends TestCase
{
    public function test_super_admin_can_view_audit_summary(): void
    {
        $user = User::query()->where('email', 'superadmin@facom.org')->firstOrFail();

        $this->actingAs($user)
            ->getJson('/api/v1/audit/summary')
            ->assertOk()
            ->assertJsonStructure([
                'logs',
                'incidents',
                'access_reviews',
                'summary' => [
                    'logs_total',
                    'sensitive_actions',
                    'open_incidents',
                    'critical_incidents',
                    'pending_access_reviews',
                ],
            ]);
    }
}
