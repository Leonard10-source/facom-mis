<?php

namespace Tests\Feature;

use App\Models\User;
use Tests\TestCase;

class GisSummaryTest extends TestCase
{
    public function test_super_admin_can_view_gis_summary(): void
    {
        $user = User::query()->where('email', 'superadmin@facom.org')->firstOrFail();

        $this->actingAs($user)
            ->getJson('/api/v1/gis/summary')
            ->assertOk()
            ->assertJsonStructure([
                'layers',
                'features',
                'summary' => [
                    'layers_total',
                    'features_total',
                    'high_risk_features',
                    'public_layers',
                ],
            ]);
    }
}
