<?php

namespace Tests\Feature;

use App\Models\Menu;
use App\Models\Permission;
use App\Models\User;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;

class PermissionSyncApiTest extends TestCase
{
    public function test_permissions_sync_accepts_frontend_map_payload(): void
    {
        $admin = User::query()->where('email', 'superadmin@facom.org')->firstOrFail();
        $target = User::query()->create([
            'name' => 'Permission Target',
            'email' => 'perm.target.'.uniqid().'@facom.org',
            'password' => Hash::make('FacomLocal@2026!'),
            'role' => 'Agent',
            'location_id' => $admin->location_id,
            'is_active' => true,
        ]);

        $menus = Menu::query()->where('is_active', true)->orderBy('sort_order')->take(3)->get();
        $payload = [];

        foreach ($menus as $menu) {
            $payload[$menu->id] = [
                'read' => true,
                'create' => true,
                'update' => false,
                'delete' => false,
                'approve' => false,
                'export' => true,
            ];
        }

        $this->actingAs($admin)
            ->postJson('/api/permissions/sync', [
                'user_id' => $target->id,
                'permissions' => $payload,
            ])
            ->assertOk()
            ->assertJsonPath('message', 'Permissions synchronisees.');

        foreach ($menus as $menu) {
            $this->assertDatabaseHas('permissions', [
                'user_id' => $target->id,
                'role' => null,
                'menu_id' => $menu->id,
                'can_read' => 1,
                'can_create' => 1,
                'can_export' => 1,
            ]);
        }

        Permission::query()->where('user_id', $target->id)->delete();
        $target->delete();
    }

    public function test_permissions_index_returns_role_matrix(): void
    {
        $admin = User::query()->where('email', 'superadmin@facom.org')->firstOrFail();

        $this->actingAs($admin)
            ->getJson('/api/permissions?role=Agent')
            ->assertOk()
            ->assertJsonPath('role', 'Agent')
            ->assertJsonStructure(['role_matrix', 'menus']);
    }

    public function test_locked_user_session_is_rejected_by_active_middleware(): void
    {
        $admin = User::query()->where('email', 'superadmin@facom.org')->firstOrFail();
        $agent = User::query()->create([
            'name' => 'Agent Locked',
            'email' => 'agent.locked.'.uniqid().'@facom.org',
            'password' => Hash::make('FacomLocal@2026!'),
            'role' => 'Agent',
            'location_id' => $admin->location_id,
            'is_active' => true,
        ]);

        $this->actingAs($agent)
            ->getJson('/api/me')
            ->assertOk();

        $agent->forceFill(['is_active' => false])->save();

        $this->actingAs($agent)
            ->getJson('/api/me')
            ->assertForbidden()
            ->assertJsonPath('message', 'Ce compte est desactive.');

        $agent->delete();
    }
}
