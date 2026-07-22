<?php

namespace Tests\Feature;

use App\Models\User;
use Tests\TestCase;

class PartnershipsSummaryTest extends TestCase
{
    public function test_super_admin_can_view_partnerships_summary(): void
    {
        $user = User::query()->where('email', 'superadmin@facom.org')->firstOrFail();

        $this->actingAs($user)
            ->getJson('/api/v1/partnerships/summary')
            ->assertOk()
            ->assertJsonStructure([
                'partners',
                'agreements',
                'summary' => [
                    'partners_total',
                    'active_agreements',
                    'agreements_value_usd',
                    'pending_agreements',
                ],
            ]);
    }
}
