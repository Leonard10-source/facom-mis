<?php

namespace Tests\Feature;

use App\Models\User;
use Tests\TestCase;

class LogisticsSummaryTest extends TestCase
{
    public function test_super_admin_can_view_logistics_summary(): void
    {
        $user = User::query()->where('email', 'superadmin@facom.org')->firstOrFail();

        $this->actingAs($user)
            ->getJson('/api/v1/logistics/summary')
            ->assertOk()
            ->assertJsonStructure([
                'warehouses',
                'items',
                'movements',
                'alerts',
                'summary' => [
                    'warehouses_total',
                    'items_total',
                    'stock_alerts',
                    'stock_value_usd',
                ],
            ]);
    }
}
