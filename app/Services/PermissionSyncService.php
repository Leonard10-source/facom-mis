<?php

namespace App\Services;

use App\Models\Menu;
use App\Models\Permission;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class PermissionSyncService
{
    /**
     * @return array<int, array{menu_id: int, can_create: bool, can_read: bool, can_update: bool, can_delete: bool, can_approve: bool, can_export: bool}>
     */
    public function normalizePermissions(mixed $permissions): array
    {
        if (! is_array($permissions) || $permissions === []) {
            throw ValidationException::withMessages([
                'permissions' => ['Le tableau des permissions est requis.'],
            ]);
        }

        if (! array_is_list($permissions)) {
            $normalized = [];

            foreach ($permissions as $menuId => $abilities) {
                if (! is_array($abilities)) {
                    continue;
                }

                $normalized[] = $this->abilityRow((int) $menuId, $abilities);
            }

            return $normalized;
        }

        return array_map(function (array $permission): array {
            $menuId = (int) ($permission['menu_id'] ?? 0);

            return $this->abilityRow($menuId, $permission);
        }, $permissions);
    }

    public function sync(?int $userId, ?string $role, array $permissions): void
    {
        if (blank($userId) && blank($role)) {
            throw ValidationException::withMessages([
                'role' => ['Selectionnez un utilisateur ou un role.'],
            ]);
        }

        $rows = $this->normalizePermissions($permissions);

        DB::transaction(function () use ($userId, $role, $rows): void {
            $query = Permission::query();

            if ($userId) {
                $query->where('user_id', $userId);
            } else {
                $query->whereNull('user_id')->where('role', $role);
            }

            $query->delete();

            foreach ($rows as $permission) {
                if (! Menu::query()->whereKey($permission['menu_id'])->exists()) {
                    throw ValidationException::withMessages([
                        'permissions' => ['Menu introuvable pour une permission.'],
                    ]);
                }

                Permission::query()->create([
                    ...$permission,
                    'user_id' => $userId,
                    'role' => $userId ? null : $role,
                ]);
            }
        });
    }

    /**
     * Matrix keyed by menu_id for admin UI checkboxes.
     *
     * @return array<int, array{read: bool, create: bool, update: bool, delete: bool, approve: bool, export: bool}>
     */
    public function roleMatrix(string $role): array
    {
        $menus = Menu::query()->where('is_active', true)->orderBy('sort_order')->get();
        $permissions = Permission::query()
            ->whereNull('user_id')
            ->where('role', $role)
            ->get()
            ->keyBy('menu_id');

        $matrix = [];

        foreach ($menus as $menu) {
            $permission = $permissions->get($menu->id);

            $matrix[$menu->id] = [
                'read' => (bool) ($permission?->can_read ?? false),
                'create' => (bool) ($permission?->can_create ?? false),
                'update' => (bool) ($permission?->can_update ?? false),
                'delete' => (bool) ($permission?->can_delete ?? false),
                'approve' => (bool) ($permission?->can_approve ?? false),
                'export' => (bool) ($permission?->can_export ?? false),
            ];
        }

        return $matrix;
    }

    /**
     * @param  array<string, mixed>  $abilities
     * @return array{menu_id: int, can_create: bool, can_read: bool, can_update: bool, can_delete: bool, can_approve: bool, can_export: bool}
     */
    private function abilityRow(int $menuId, array $abilities): array
    {
        if ($menuId < 1) {
            throw ValidationException::withMessages([
                'permissions' => ['Chaque permission doit referencer un menu valide.'],
            ]);
        }

        return [
            'menu_id' => $menuId,
            'can_create' => $this->boolAbility($abilities, 'create', 'can_create'),
            'can_read' => $this->boolAbility($abilities, 'read', 'can_read'),
            'can_update' => $this->boolAbility($abilities, 'update', 'can_update'),
            'can_delete' => $this->boolAbility($abilities, 'delete', 'can_delete'),
            'can_approve' => $this->boolAbility($abilities, 'approve', 'can_approve'),
            'can_export' => $this->boolAbility($abilities, 'export', 'can_export'),
        ];
    }

    /**
     * @param  array<string, mixed>  $abilities
     */
    private function boolAbility(array $abilities, string $short, string $long): bool
    {
        return (bool) ($abilities[$short] ?? $abilities[$long] ?? false);
    }
}
