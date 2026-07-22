<?php

namespace Tests\Feature;

use App\Models\Location;
use App\Models\User;
use Tests\TestCase;

class LogisticsModuleTest extends TestCase
{
    public function test_super_admin_can_view_logistics_summary(): void
    {
        $user = User::query()->where('email', 'superadmin@facom.org')->firstOrFail();

        $this->actingAs($user)
            ->getJson('/api/v1/logistics/summary')
            ->assertOk()
            ->assertJsonStructure([
                'summary' => [
                    'warehouses_total',
                    'items_total',
                    'stock_alerts',
                    'stock_out_items',
                    'movements_total',
                    'stock_value_usd',
                ],
                'statistics' => [
                    'by_warehouse',
                    'by_category',
                    'stock_alerts',
                    'stock_out_items',
                    'recent_movements',
                ],
                'warehouses',
                'projects',
            ]);
    }

    public function test_super_admin_can_manage_warehouses_items_and_movements(): void
    {
        $user = User::query()->where('email', 'superadmin@facom.org')->firstOrFail();
        $suffix = now()->format('His');
        $locationId = Location::query()->value('id');
        $this->assertNotNull($locationId);

        $warehouseId = $this->actingAs($user)
            ->postJson('/api/v1/logistics/warehouses', [
                'name' => 'Entrepot Central '.$suffix,
                'code' => 'WH-'.$suffix,
                'manager_name' => 'Logisticien Test',
                'status' => 'active',
                'location_id' => $locationId,
            ])
            ->assertCreated()
            ->assertJsonPath('warehouse.name', 'Entrepot Central '.$suffix)
            ->json('warehouse.id');

        $this->actingAs($user)
            ->getJson("/api/v1/logistics/warehouses/{$warehouseId}")
            ->assertOk()
            ->assertJsonPath('warehouse.id', $warehouseId);

        $itemId = $this->actingAs($user)
            ->postJson('/api/v1/logistics/items', [
                'warehouse_id' => $warehouseId,
                'sku' => 'SKU-'.$suffix,
                'name' => 'Kits hygiene '.$suffix,
                'category' => 'NFI',
                'unit' => 'kit',
                'quantity_on_hand' => 20,
                'minimum_quantity' => 10,
                'unit_cost' => 15,
                'currency' => 'USD',
            ])
            ->assertCreated()
            ->assertJsonPath('item.sku', 'SKU-'.$suffix)
            ->json('item.id');

        $this->actingAs($user)
            ->postJson("/api/v1/logistics/items/{$itemId}/movements", [
                'movement_type' => 'in',
                'quantity' => 5,
                'movement_date' => now()->toDateString(),
                'reference' => 'REC-'.$suffix,
                'notes' => 'Reception test',
            ])
            ->assertCreated()
            ->assertJsonPath('item.quantity_on_hand', '25.00');

        $this->actingAs($user)
            ->postJson("/api/v1/logistics/items/{$itemId}/movements", [
                'movement_type' => 'out',
                'quantity' => 8,
                'movement_date' => now()->toDateString(),
                'reference' => 'OUT-'.$suffix,
            ])
            ->assertCreated()
            ->assertJsonPath('item.quantity_on_hand', '17.00');

        $this->actingAs($user)
            ->postJson("/api/v1/logistics/items/{$itemId}/movements", [
                'movement_type' => 'out',
                'quantity' => 100,
                'movement_date' => now()->toDateString(),
            ])
            ->assertStatus(422);

        $this->actingAs($user)
            ->getJson('/api/v1/logistics/items?search='.$suffix)
            ->assertOk()
            ->assertJsonFragment(['id' => $itemId]);

        $this->actingAs($user)
            ->getJson('/api/v1/logistics/movements?search='.$suffix)
            ->assertOk()
            ->assertJsonFragment(['reference' => 'REC-'.$suffix]);

        $this->actingAs($user)
            ->putJson("/api/v1/logistics/items/{$itemId}", [
                'warehouse_id' => $warehouseId,
                'sku' => 'SKU-'.$suffix,
                'name' => 'Kits hygiene '.$suffix,
                'category' => 'NFI',
                'unit' => 'kit',
                'minimum_quantity' => 50,
                'unit_cost' => 15,
                'currency' => 'USD',
            ])
            ->assertOk()
            ->assertJsonPath('item.minimum_quantity', '50.00');

        $this->actingAs($user)
            ->getJson('/api/v1/logistics/items?alerts_only=1&search='.$suffix)
            ->assertOk()
            ->assertJsonFragment(['id' => $itemId]);
    }
}
