<?php

namespace Tests\Feature;

use App\Models\User;
use Tests\TestCase;

class ProcurementSummaryTest extends TestCase
{
    public function test_super_admin_can_view_procurement_summary(): void
    {
        $user = User::query()->where('email', 'superadmin@facom.org')->firstOrFail();

        $this->actingAs($user)
            ->getJson('/api/v1/procurement/summary')
            ->assertOk()
            ->assertJsonStructure([
                'suppliers',
                'requests',
                'orders',
                'summary' => [
                    'suppliers_total',
                    'requests_total',
                    'pending_requests',
                    'approved_requests',
                    'orders_total_amount',
                ],
            ]);
    }
}
