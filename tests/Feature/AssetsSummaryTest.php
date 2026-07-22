<?php

namespace Tests\Feature;

use App\Models\User;
use Tests\TestCase;

class AssetsSummaryTest extends TestCase
{
    public function test_super_admin_can_view_assets_summary(): void
    {
        $user = User::query()->where('email', 'superadmin@facom.org')->firstOrFail();

        $this->actingAs($user)
            ->getJson('/api/v1/assets/summary')
            ->assertOk()
            ->assertJsonStructure([
                'assets',
                'assignments',
                'maintenances',
                'summary' => [
                    'assets_total',
                    'assigned_assets',
                    'current_value',
                    'maintenance_due',
                ],
            ]);
    }

    public function test_asset_assignment_lifecycle_prevents_duplicate_active_assignment(): void
    {
        $user = User::query()->where('email', 'superadmin@facom.org')->firstOrFail();
        $suffix = uniqid();
        $beforeDue = $this->actingAs($user)
            ->getJson('/api/v1/assets/summary')
            ->assertOk()
            ->json('summary.maintenance_due');

        $assetId = $this->actingAs($user)
            ->postJson('/api/v1/assets', [
                'name' => 'Laptop terrain '.$suffix,
                'category' => 'IT',
                'serial_number' => 'SN-'.$suffix,
                'purchase_date' => now()->toDateString(),
                'purchase_value' => 1000,
                'current_value' => 900,
                'currency' => 'USD',
                'condition' => 'good',
                'status' => 'available',
            ])
            ->assertCreated()
            ->json('asset.id');

        $assignmentId = $this->actingAs($user)
            ->postJson("/api/v1/assets/{$assetId}/assignments", [
                'assigned_at' => now()->toDateString(),
                'assigned_to_name' => 'Equipe terrain',
                'status' => 'active',
            ])
            ->assertCreated()
            ->json('assignment.id');

        $this->actingAs($user)
            ->postJson("/api/v1/assets/{$assetId}/assignments", [
                'assigned_at' => now()->toDateString(),
                'assigned_to_name' => 'Autre equipe',
                'status' => 'active',
            ])
            ->assertStatus(422);

        $this->actingAs($user)
            ->putJson("/api/v1/assets/assignments/{$assignmentId}", [
                'assigned_at' => now()->toDateString(),
                'returned_at' => now()->toDateString(),
                'assigned_to_name' => 'Equipe terrain',
                'status' => 'returned',
            ])
            ->assertOk()
            ->assertJsonPath('assignment.status', 'returned')
            ->assertJsonPath('assignment.asset.status', 'available');

        $this->actingAs($user)
            ->putJson("/api/v1/assets/{$assetId}", [
                'name' => 'Laptop terrain reforme '.$suffix,
                'category' => 'IT',
                'serial_number' => 'SN-'.$suffix,
                'purchase_date' => now()->toDateString(),
                'purchase_value' => 1000,
                'current_value' => 200,
                'currency' => 'USD',
                'condition' => 'fair',
                'status' => 'retired',
            ])
            ->assertOk()
            ->assertJsonPath('asset.status', 'retired');
    }

    public function test_completed_maintenance_is_not_counted_as_overdue(): void
    {
        $user = User::query()->where('email', 'superadmin@facom.org')->firstOrFail();
        $suffix = uniqid();
        $beforeDue = $this->actingAs($user)
            ->getJson('/api/v1/assets/summary')
            ->assertOk()
            ->json('summary.maintenance_due');

        $assetId = $this->actingAs($user)
            ->postJson('/api/v1/assets', [
                'name' => 'Generateur '.$suffix,
                'category' => 'Energie',
                'purchase_value' => 3000,
                'current_value' => 2800,
                'currency' => 'USD',
                'condition' => 'good',
                'status' => 'available',
            ])
            ->assertCreated()
            ->json('asset.id');

        $this->actingAs($user)
            ->postJson("/api/v1/assets/{$assetId}/maintenances", [
                'maintenance_date' => now()->subDays(10)->toDateString(),
                'maintenance_type' => 'Preventive',
                'provider' => 'FACOM technique',
                'cost_amount' => 120,
                'currency' => 'USD',
                'description' => 'Controle periodique effectue.',
                'next_due_date' => now()->subDay()->toDateString(),
                'status' => 'completed',
            ])
            ->assertCreated();

        $afterDue = $this->actingAs($user)
            ->getJson('/api/v1/assets/summary')
            ->assertOk()
            ->json('summary.maintenance_due');

        $this->assertSame($beforeDue, $afterDue);
    }
}
