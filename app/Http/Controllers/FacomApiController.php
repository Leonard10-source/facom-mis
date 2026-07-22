<?php

namespace App\Http\Controllers;

use App\Models\AuditLog;
use App\Models\Location;
use App\Models\Menu;
use App\Models\ModuleRecord;
use App\Models\Permission;
use App\Models\User;
use App\Services\PermissionSyncService;
use App\Services\SecurityAlertService;
use App\Support\PasswordPolicy;
use App\Support\PaginatesLists;
use App\Support\Totp;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

class FacomApiController extends Controller
{
    use PaginatesLists;

    public function __construct(
        private readonly PermissionSyncService $permissions,
        private readonly SecurityAlertService $securityAlerts,
    ) {
    }

    public function login(Request $request): JsonResponse
    {
        $credentials = $request->validate([
            'email' => ['required', 'email'],
            'password' => ['required', 'string'],
        ]);

        $user = User::query()->where('email', $credentials['email'])->first();

        if ($user?->isLocked()) {
            AuditLog::record($request, 'auth.login_blocked', $user, [
                'email' => $credentials['email'],
                'reason' => $user->locked_reason,
            ], $user->id);
            $this->securityAlerts->onFailedLogin($request, $user);

            return response()->json([
                'message' => 'Compte verrouille — contactez l\'administrateur systeme.',
                'locked' => true,
            ], 423);
        }

        if ($user && ! $user->is_active) {
            AuditLog::record($request, 'auth.login_blocked', $user, [
                'email' => $credentials['email'],
                'reason' => 'Compte desactive',
            ], $user->id);

            return response()->json(['message' => 'Ce compte est desactive.'], 403);
        }

        if (! Auth::attempt($credentials, false)) {
            if ($user) {
                $lockedNow = $user->registerFailedLogin();
                AuditLog::record($request, $lockedNow ? 'security.auto_lock' : 'auth.login_failed', $user, [
                    'email' => $credentials['email'],
                    'failed_login_attempts' => $user->failed_login_attempts,
                ], $user->id);
                $this->securityAlerts->onFailedLogin($request, $user->fresh());

                if ($lockedNow) {
                    return response()->json([
                        'message' => 'Compte verrouille apres 5 tentatives echouees — contactez l\'administrateur systeme.',
                        'locked' => true,
                    ], 423);
                }
            } else {
                AuditLog::record($request, 'auth.login_failed', null, [
                    'email' => $credentials['email'],
                ]);
                $this->securityAlerts->onFailedLogin($request, null);
            }

            return response()->json(['message' => 'Identifiants invalides.'], 422);
        }

        $user = $request->user();

        if (! $user->is_active || $user->isLocked()) {
            Auth::logout();

            return response()->json([
                'message' => $user->isLocked()
                    ? 'Compte verrouille — contactez l\'administrateur systeme.'
                    : 'Ce compte est desactive.',
                'locked' => $user->isLocked(),
            ], $user->isLocked() ? 423 : 403);
        }

        if ($user->mfaIsActive()) {
            Auth::logout();
            $request->session()->regenerate();
            $request->session()->put('mfa_pending_user_id', $user->id);
            $request->session()->put('mfa_pending_remember', $request->boolean('remember'));

            return response()->json([
                'mfa_required' => true,
                'message' => 'Saisissez le code MFA de votre application d\'authentification.',
                'csrf_token' => csrf_token(),
            ]);
        }

        return $this->completeLogin($request, $user, $request->boolean('remember'));
    }

    public function verifyMfa(Request $request): JsonResponse
    {
        $data = $request->validate([
            'code' => ['required', 'string', 'max:12'],
        ]);

        $userId = $request->session()->get('mfa_pending_user_id');
        abort_unless($userId, 422, 'Aucune MFA expiree. Reconnectez-vous.');

        $user = User::query()->find($userId);
        abort_unless($user && $user->mfaIsActive() && $user->is_active && ! $user->isLocked(), 422, 'Session MFA invalide.');

        $secret = $user->mfaSecretPlain();
        if (! $secret || ! Totp::verify($secret, $data['code'])) {
            $lockedNow = $user->registerFailedLogin();
            AuditLog::record($request, $lockedNow ? 'security.auto_lock' : 'auth.mfa_failed', $user, [
                'failed_login_attempts' => $user->failed_login_attempts,
            ], $user->id);

            if ($lockedNow) {
                $request->session()->forget(['mfa_pending_user_id', 'mfa_pending_remember']);

                return response()->json([
                    'message' => 'Compte verrouille apres trop de tentatives MFA — contactez l\'administrateur systeme.',
                    'locked' => true,
                ], 423);
            }

            return response()->json(['message' => 'Code MFA invalide.'], 422);
        }

        $remember = (bool) $request->session()->pull('mfa_pending_remember', false);
        $request->session()->forget('mfa_pending_user_id');

        return $this->completeLogin($request, $user, $remember);
    }

    public function beginMfaSetup(Request $request): JsonResponse
    {
        $user = $request->user();
        abort_unless($user, 401);

        $secret = Totp::generateSecret();
        $request->session()->put('mfa_setup_secret', $secret);

        return response()->json([
            'secret' => $secret,
            'otpauth_url' => Totp::provisioningUri($secret, $user->email),
            'message' => 'Scannez le secret dans votre application TOTP puis confirmez avec un code.',
        ]);
    }

    public function confirmMfaSetup(Request $request): JsonResponse
    {
        $user = $request->user();
        abort_unless($user, 401);

        $data = $request->validate([
            'code' => ['required', 'string', 'max:12'],
        ]);

        $secret = $request->session()->get('mfa_setup_secret');
        abort_unless(filled($secret), 422, 'Configuration MFA expiree. Relancez l\'activation.');

        if (! Totp::verify($secret, $data['code'])) {
            return response()->json(['message' => 'Code MFA invalide.'], 422);
        }

        $user->setMfaSecretPlain($secret);
        $user->forceFill([
            'mfa_enabled' => true,
            'mfa_confirmed_at' => now(),
        ])->save();
        $request->session()->forget('mfa_setup_secret');
        AuditLog::record($request, 'security.mfa_enable', $user);

        return response()->json([
            'message' => 'MFA activee.',
            'user' => $user->fresh()->load('location'),
        ]);
    }

    public function disableMfa(Request $request): JsonResponse
    {
        $user = $request->user();
        abort_unless($user, 401);

        $data = $request->validate([
            'code' => ['required', 'string', 'max:12'],
            'password' => ['required', 'string'],
        ]);

        abort_unless(Auth::guard('web')->validate([
            'email' => $user->email,
            'password' => $data['password'],
        ]), 422, 'Mot de passe incorrect.');

        $secret = $user->mfaSecretPlain();
        abort_unless($secret && Totp::verify($secret, $data['code']), 422, 'Code MFA invalide.');

        $user->setMfaSecretPlain(null);
        $user->forceFill([
            'mfa_enabled' => false,
            'mfa_confirmed_at' => null,
        ])->save();
        AuditLog::record($request, 'security.mfa_disable', $user);

        return response()->json([
            'message' => 'MFA desactivee.',
            'user' => $user->fresh()->load('location'),
        ]);
    }

    public function logout(Request $request): JsonResponse
    {
        AuditLog::record($request, 'auth.logout', $request->user());
        Auth::guard('web')->logout();
        $request->session()->invalidate();
        $request->session()->regenerateToken();

        return response()->json([
            'message' => 'Deconnexion effectuee.',
            'csrf_token' => csrf_token(),
        ]);
    }

    public function me(Request $request): JsonResponse
    {
        $user = $request->user()?->load('location', 'permissions.menu');

        if (! $user) {
            return response()->json([
                'user' => null,
                'csrf_token' => csrf_token(),
            ]);
        }

        return response()->json([
            'user' => $user,
            'menus' => Menu::query()->where('is_active', true)->orderBy('sort_order')->get(),
            'permissions' => $this->permissionMap($user),
            'security' => [
                'must_change_password' => $user->passwordIsExpired(),
                'password_change_enforced' => (bool) config('facom_security.password.enforce_change', false),
                'mfa_active' => $user->mfaIsActive(),
                'mfa_recommended' => $user->mfaIsRecommended(),
                'mfa_enforced' => (bool) config('facom_security.mfa.enforce', false),
                'password_policy' => PasswordPolicy::summary(),
            ],
            'csrf_token' => csrf_token(),
        ]);
    }

    public function updateProfile(Request $request): JsonResponse
    {
        $user = $request->user();

        $data = $request->validate([
            'name' => ['required', 'string', 'max:255'],
            'phone' => ['nullable', 'string', 'max:40'],
            'job_title' => ['nullable', 'string', 'max:120'],
            'password' => ['nullable', ...PasswordPolicy::rules(confirmed: true)],
        ]);

        if (blank($data['password'] ?? null)) {
            unset($data['password'], $data['password_confirmation']);
        }

        $user->update($data);
        if (! blank($data['password'] ?? null)) {
            $user->markPasswordChanged(false);
            $this->revokeOtherSessions($request, $user->id);
        }
        AuditLog::record($request, 'profile.update', $user);

        return $this->me($request);
    }

    public function locations(Request $request): JsonResponse
    {
        $this->authorizeMenu($request, 'settings', 'read');

        return response()->json([
            'locations' => Location::query()->orderBy('name')->get(),
        ]);
    }

    public function storeLocation(Request $request): JsonResponse
    {
        $this->authorizeMenu($request, 'settings', 'create');

        $location = Location::query()->create($request->validate([
            'code' => ['required', 'string', 'max:40', 'unique:locations,code'],
            'name' => ['required', 'string', 'max:180'],
            'country' => ['required', 'string', 'max:120'],
            'city' => ['nullable', 'string', 'max:120'],
            'description' => ['nullable', 'string'],
            'is_active' => ['boolean'],
        ]));

        AuditLog::record($request, 'location.create', $location);

        return response()->json(['location' => $location], 201);
    }

    public function updateLocation(Request $request, Location $location): JsonResponse
    {
        $this->authorizeMenu($request, 'settings', 'update');

        $location->update($request->validate([
            'code' => ['required', 'string', 'max:40', Rule::unique('locations', 'code')->ignore($location)],
            'name' => ['required', 'string', 'max:180'],
            'country' => ['required', 'string', 'max:120'],
            'city' => ['nullable', 'string', 'max:120'],
            'description' => ['nullable', 'string'],
            'is_active' => ['boolean'],
        ]));

        AuditLog::record($request, 'location.update', $location);

        return response()->json(['location' => $location]);
    }

    public function destroyLocation(Request $request, Location $location): JsonResponse
    {
        $this->authorizeMenu($request, 'settings', 'delete');
        AuditLog::record($request, 'location.delete', $location);
        $location->delete();

        return response()->json(['message' => 'Localisation supprimee.']);
    }

    public function users(Request $request): JsonResponse
    {
        abort_unless(
            $request->user()?->canAccess('settings', 'read') || $request->user()?->canAccess('audit', 'read'),
            403,
            'Acces refuse.',
        );

        return response()->json([
            'users' => User::query()->with('location')->orderBy('name')->get(),
        ]);
    }

    public function storeUser(Request $request): JsonResponse
    {
        $this->authorizeMenu($request, 'settings', 'create');

        $data = $request->validate([
            'name' => ['required', 'string', 'max:255'],
            'email' => ['required', 'email', 'max:255', 'unique:users,email'],
            'password' => ['required', ...PasswordPolicy::rules()],
            'role' => ['required', 'string', Rule::in(['Super Admin', 'Admin', 'Manager', 'Agent', 'Viewer'])],
            'location_id' => ['nullable', 'exists:locations,id'],
            'phone' => ['nullable', 'string', 'max:40'],
            'job_title' => ['nullable', 'string', 'max:120'],
            'is_active' => ['boolean'],
        ]);

        abort_if($data['role'] === 'Super Admin' && $request->user()->role !== 'Super Admin', 403, 'Seul un Super Admin peut creer un compte Super Admin.');

        $user = User::query()->create([
            ...$data,
            'password_changed_at' => now(),
            'must_change_password' => true,
        ]);
        AuditLog::record($request, 'user.create', $user);

        return response()->json(['user' => $user->load('location')], 201);
    }

    public function updateUser(Request $request, User $user): JsonResponse
    {
        $this->authorizeMenu($request, 'settings', 'update');

        $data = $request->validate([
            'name' => ['required', 'string', 'max:255'],
            'email' => ['required', 'email', 'max:255', Rule::unique('users', 'email')->ignore($user)],
            'password' => ['nullable', ...PasswordPolicy::rules()],
            'role' => ['required', 'string', Rule::in(['Super Admin', 'Admin', 'Manager', 'Agent', 'Viewer'])],
            'location_id' => ['nullable', 'exists:locations,id'],
            'phone' => ['nullable', 'string', 'max:40'],
            'job_title' => ['nullable', 'string', 'max:120'],
            'is_active' => ['boolean'],
        ]);

        abort_if(
            ($user->role === 'Super Admin' || ($data['role'] ?? null) === 'Super Admin') && $request->user()->role !== 'Super Admin',
            403,
            'Seul un Super Admin peut modifier un compte Super Admin.',
        );

        $passwordChanged = ! blank($data['password'] ?? null);
        if (! $passwordChanged) {
            unset($data['password']);
        }

        $user->update($data);
        if ($passwordChanged) {
            $user->markPasswordChanged(true);
            DB::table('sessions')->where('user_id', $user->id)->delete();
        }
        AuditLog::record($request, 'user.update', $user);

        return response()->json(['user' => $user->load('location')]);
    }

    public function destroyUser(Request $request, User $user): JsonResponse
    {
        $this->authorizeMenu($request, 'settings', 'delete');
        abort_if($user->id === $request->user()->id, 422, 'Vous ne pouvez pas supprimer votre propre compte.');
        abort_if($user->role === 'Super Admin' && $request->user()->role !== 'Super Admin', 403, 'Seul un Super Admin peut supprimer un compte Super Admin.');
        abort_if($user->role === 'Super Admin' && User::query()->where('role', 'Super Admin')->whereKeyNot($user->id)->count() === 0, 422, 'Le dernier Super Admin ne peut pas etre supprime.');
        AuditLog::record($request, 'user.delete', $user);
        $user->delete();

        return response()->json(['message' => 'Utilisateur supprime.']);
    }

    public function toggleUserLock(Request $request, User $user): JsonResponse
    {
        $this->authorizeMenu($request, 'audit', 'update');
        abort_if($user->id === $request->user()->id, 422, 'Vous ne pouvez pas verrouiller votre propre compte.');
        abort_if($user->role === 'Super Admin' && $request->user()->role !== 'Super Admin', 403, 'Seul un Super Admin peut verrouiller un compte Super Admin.');

        $data = $request->validate([
            'locked' => ['required', 'boolean'],
            'reason' => ['nullable', 'string', 'max:255'],
        ]);

        $unlockedSuperAdmins = User::query()
            ->where('role', 'Super Admin')
            ->whereKeyNot($user->id)
            ->where('is_active', true)
            ->whereNull('locked_at')
            ->count();

        abort_if($data['locked'] && $user->role === 'Super Admin' && $unlockedSuperAdmins === 0, 422, 'Le dernier Super Admin actif ne peut pas etre verrouille.');

        if ($data['locked']) {
            $user->lockAccount($data['reason'] ?? 'Verrouille par un administrateur.', $request->user()->id);
            AuditLog::record($request, 'security.user_lock', $user, [
                'reason' => $user->locked_reason,
            ]);
        } else {
            $user->unlockAccount();
            AuditLog::record($request, 'security.user_unlock', $user);
        }

        return response()->json([
            'message' => $data['locked'] ? 'Compte utilisateur verrouille.' : 'Compte utilisateur deverrouille.',
            'user' => $user->fresh()->load('location', 'lockedByUser'),
        ]);
    }

    public function menus(Request $request): JsonResponse
    {
        $this->authorizeMenu($request, 'settings', 'read');

        $role = $request->query('role');
        if (is_string($role) && ! in_array($role, ['Admin', 'Manager', 'Agent', 'Viewer'], true)) {
            $role = null;
        }

        return response()->json([
            'menus' => Menu::query()->orderBy('sort_order')->get(),
            'permissions' => Permission::query()->with('menu', 'user')->get(),
            'role_matrix' => $role ? $this->permissions->roleMatrix($role) : null,
            'role' => $role,
        ]);
    }

    public function syncPermissions(Request $request): JsonResponse
    {
        $this->authorizeMenu($request, 'settings', 'update');

        $data = $request->validate([
            'user_id' => ['nullable', 'exists:users,id'],
            'role' => ['nullable', 'string', Rule::in(['Admin', 'Manager', 'Agent', 'Viewer'])],
            'permissions' => ['required', 'array'],
        ]);

        $this->permissions->sync(
            isset($data['user_id']) ? (int) $data['user_id'] : null,
            $data['role'] ?? null,
            $data['permissions'],
        );

        AuditLog::record($request, 'permission.sync', null, ['target' => $data['user_id'] ?? $data['role']]);

        $role = $data['role'] ?? null;

        return response()->json([
            'message' => 'Permissions synchronisees.',
            'menus' => Menu::query()->orderBy('sort_order')->get(),
            'permissions' => Permission::query()->with('menu', 'user')->get(),
            'role_matrix' => $role ? $this->permissions->roleMatrix($role) : null,
            'role' => $role,
        ]);
    }

    public function records(Request $request, string $menuKey): JsonResponse
    {
        $menu = $this->menu($menuKey);
        $this->authorizeMenu($request, $menuKey, 'read');

        $records = ModuleRecord::query()
            ->with('menu', 'location', 'owner')
            ->where('menu_id', $menu->id)
            ->visibleFor($request->user())
            ->latest()
            ->paginate($this->listLimit($request));

        return response()->json([
            'records' => $records->items(),
            'meta' => $this->paginationMeta($records),
        ]);
    }

    public function storeRecord(Request $request, string $menuKey): JsonResponse
    {
        $menu = $this->menu($menuKey);
        $this->authorizeMenu($request, $menuKey, 'create');

        $data = $this->recordData($request);
        $data['menu_id'] = $menu->id;
        $data['owner_id'] = $request->user()->id;
        $data['location_id'] = $request->user()->isGlobalAdmin() ? ($data['location_id'] ?? $request->user()->location_id) : $request->user()->location_id;

        $record = ModuleRecord::query()->create($data);
        AuditLog::record($request, 'record.create', $record, ['menu' => $menuKey]);

        return response()->json(['record' => $record->load('menu', 'location', 'owner')], 201);
    }

    public function updateRecord(Request $request, string $menuKey, ModuleRecord $record): JsonResponse
    {
        $this->authorizeRecord($request, $menuKey, $record, 'update');
        $data = $this->recordData($request);
        $data['location_id'] = $request->user()->isGlobalAdmin() ? ($data['location_id'] ?? $record->location_id) : $record->location_id;

        $record->update($data);
        AuditLog::record($request, 'record.update', $record, ['menu' => $menuKey]);

        return response()->json(['record' => $record->load('menu', 'location', 'owner')]);
    }

    public function destroyRecord(Request $request, string $menuKey, ModuleRecord $record): JsonResponse
    {
        $this->authorizeRecord($request, $menuKey, $record, 'delete');
        AuditLog::record($request, 'record.delete', $record, ['menu' => $menuKey]);
        $record->delete();

        return response()->json(['message' => 'Enregistrement supprime.']);
    }

    public function auditLogs(Request $request): JsonResponse
    {
        $this->authorizeMenu($request, 'audit', 'read');

        return response()->json([
            'logs' => AuditLog::query()->with('user', 'location')->latest()->limit(200)->get(),
        ]);
    }

    private function permissionMap(User $user): array
    {
        $menus = Menu::query()->where('is_active', true)->get();

        return $menus->mapWithKeys(fn (Menu $menu) => [
            $menu->key => [
                'create' => $user->canAccess($menu->key, 'create'),
                'read' => $user->canAccess($menu->key, 'read'),
                'update' => $user->canAccess($menu->key, 'update'),
                'delete' => $user->canAccess($menu->key, 'delete'),
                'approve' => $user->canAccess($menu->key, 'approve'),
                'export' => $user->canAccess($menu->key, 'export'),
            ],
        ])->all();
    }

    private function authorizeMenu(Request $request, string $menuKey, string $ability): void
    {
        abort_unless($request->user()?->canAccess($menuKey, $ability), 403, 'Acces refuse.');
    }

    private function authorizeRecord(Request $request, string $menuKey, ModuleRecord $record, string $ability): void
    {
        $this->authorizeMenu($request, $menuKey, $ability);
        abort_unless($record->menu?->key === $menuKey || $record->menu_id === $this->menu($menuKey)->id, 404);
        abort_if(! $request->user()->isGlobalAdmin() && $record->location_id !== $request->user()->location_id, 403, 'Localisation non autorisee.');
    }

    private function menu(string $menuKey): Menu
    {
        return Menu::query()->where('key', $menuKey)->firstOrFail();
    }

    private function recordData(Request $request): array
    {
        return $request->validate([
            'location_id' => ['nullable', 'exists:locations,id'],
            'title' => ['required', 'string', 'max:255'],
            'status' => ['required', 'string', Rule::in(['draft', 'active'])],
            'started_at' => ['nullable', 'date'],
            'ended_at' => ['nullable', 'date', 'after_or_equal:started_at'],
            'payload' => ['nullable', 'array'],
        ]);
    }

    private function completeLogin(Request $request, User $user, bool $remember = false): JsonResponse
    {
        Auth::login($user, $remember);
        $request->session()->regenerate();
        $user->forceFill(['last_login_at' => now()])->save();
        $user->clearLoginFailures();
        AuditLog::record($request, 'auth.login', $user);

        return $this->me($request);
    }

    private function revokeOtherSessions(Request $request, int $userId): void
    {
        $currentId = $request->session()->getId();
        DB::table('sessions')
            ->where('user_id', $userId)
            ->when($currentId, fn ($query) => $query->where('id', '!=', $currentId))
            ->delete();
    }
}
