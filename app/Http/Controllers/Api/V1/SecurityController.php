<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\AccessReview;
use App\Models\AuditLog;
use App\Models\CriticalAlert;
use App\Models\SecurityIncident;
use App\Models\User;
use App\Support\AuthorizesMenuAccess;
use App\Support\PasswordPolicy;
use App\Support\PaginatesLists;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Symfony\Component\HttpFoundation\StreamedResponse;

class SecurityController extends Controller
{
    use AuthorizesMenuAccess;
    use PaginatesLists;

    private const LOGIN_ACTIONS = [
        'auth.login',
        'auth.logout',
        'auth.login_failed',
        'auth.login_blocked',
        'security.auto_lock',
        'security.user_lock',
        'security.user_unlock',
    ];

    public function summary(Request $request): JsonResponse
    {
        $this->authorizeMenu($request, 'audit', 'read');

        $incidentQuery = SecurityIncident::query()->visibleFor($request->user());
        $userQuery = User::query();
        $logQuery = AuditLog::query();

        $lockedAccounts = (clone $userQuery)->whereNotNull('locked_at')->count();
        $failedLogins24h = (clone $logQuery)
            ->whereIn('action', ['auth.login_failed', 'auth.login_blocked', 'security.auto_lock'])
            ->where('created_at', '>=', now()->subDay())
            ->count();
        $successfulLogins24h = (clone $logQuery)
            ->where('action', 'auth.login')
            ->where('created_at', '>=', now()->subDay())
            ->count();
        $sensitiveActions = (clone $logQuery)
            ->where(function ($query) {
                $query->where('action', 'like', '%delete%')
                    ->orWhere('action', 'like', '%permission%')
                    ->orWhere('action', 'like', 'security.%')
                    ->orWhere('action', 'like', 'auth.%');
            })
            ->where('created_at', '>=', now()->subDays(7))
            ->count();

        $recentFailed = AuditLog::query()
            ->with('user', 'location')
            ->whereIn('action', ['auth.login_failed', 'auth.login_blocked', 'security.auto_lock'])
            ->latest()
            ->limit(12)
            ->get();

        $recentLocks = User::query()
            ->with('location', 'lockedByUser')
            ->whereNotNull('locked_at')
            ->latest('locked_at')
            ->limit(12)
            ->get();

        $recentActions = AuditLog::query()
            ->with('user', 'location')
            ->latest()
            ->limit(12)
            ->get();

        $activeSessions = DB::table('sessions')->whereNotNull('user_id')->count();
        $pendingReviews = AccessReview::query()->where('decision', 'pending')->count();
        $openAlerts = CriticalAlert::query()->where('module_key', 'audit')->whereIn('status', ['open', 'acknowledged'])->count();
        $mfaEnabled = User::query()->where('mfa_enabled', true)->whereNotNull('mfa_confirmed_at')->count();
        $adminsWithoutMfa = User::query()
            ->whereIn('role', config('facom_security.mfa.required_roles', ['Super Admin', 'Admin']))
            ->where(function ($query) {
                $query->where('mfa_enabled', false)->orWhereNull('mfa_confirmed_at');
            })
            ->count();

        return response()->json([
            'summary' => [
                'locked_accounts' => $lockedAccounts,
                'failed_logins_24h' => $failedLogins24h,
                'successful_logins_24h' => $successfulLogins24h,
                'sensitive_actions' => $sensitiveActions,
                'open_incidents' => (clone $incidentQuery)->where('status', 'open')->count(),
                'critical_incidents' => (clone $incidentQuery)->where('severity', 'critical')->count(),
                'logs_total' => AuditLog::query()->count(),
                'users_total' => User::query()->count(),
                'active_sessions' => $activeSessions,
                'pending_reviews' => $pendingReviews,
                'open_alerts' => $openAlerts,
                'mfa_enabled_users' => $mfaEnabled,
                'admins_without_mfa' => $adminsWithoutMfa,
            ],
            'statistics' => [
                'recent_failed_logins' => $recentFailed,
                'locked_accounts' => $recentLocks,
                'recent_actions' => $recentActions,
                'password_policy' => PasswordPolicy::summary(),
                'mfa_policy' => [
                    'required_roles' => config('facom_security.mfa.required_roles', []),
                    'issuer' => config('facom_security.mfa.issuer'),
                ],
                'alert_policy' => config('facom_security.alerts'),
            ],
        ]);
    }

    public function indexAccounts(Request $request): JsonResponse
    {
        $this->authorizeMenu($request, 'audit', 'read');

        $query = User::query()->with('location', 'lockedByUser');

        $this->applyListFilters(
            $query,
            $request,
            ['name', 'email', 'role'],
            ['created_at', 'name', 'email', 'last_login_at', 'locked_at'],
            'created_at',
        );

        if ($request->boolean('locked_only')) {
            $query->whereNotNull('locked_at');
        }

        if (! blank($request->query('role'))) {
            $query->where('role', $request->query('role'));
        }

        $users = $query->paginate($this->listLimit($request));

        return response()->json([
            'users' => $users->items(),
            'pagination' => $this->paginationMeta($users),
            'meta' => $this->paginationMeta($users),
        ]);
    }

    public function lockAccount(Request $request, User $user): JsonResponse
    {
        $this->authorizeMenu($request, 'audit', 'update');
        abort_if($user->id === $request->user()->id, 422, 'Vous ne pouvez pas verrouiller votre propre compte.');
        abort_if($user->role === 'Super Admin' && $request->user()->role !== 'Super Admin', 403, 'Seul un Super Admin peut verrouiller un compte Super Admin.');

        $data = $request->validate([
            'reason' => ['nullable', 'string', 'max:255'],
        ]);

        $unlockedSuperAdmins = User::query()
            ->where('role', 'Super Admin')
            ->whereKeyNot($user->id)
            ->where('is_active', true)
            ->whereNull('locked_at')
            ->count();
        abort_if($user->role === 'Super Admin' && $unlockedSuperAdmins === 0, 422, 'Le dernier Super Admin actif ne peut pas etre verrouille.');

        $user->lockAccount($data['reason'] ?? 'Verrouille par un administrateur.', $request->user()->id);
        AuditLog::record($request, 'security.user_lock', $user, ['reason' => $user->locked_reason]);

        return response()->json([
            'message' => 'Compte utilisateur verrouille.',
            'user' => $user->fresh()->load('location', 'lockedByUser'),
        ]);
    }

    public function unlockAccount(Request $request, User $user): JsonResponse
    {
        $this->authorizeMenu($request, 'audit', 'update');
        abort_if($user->role === 'Super Admin' && $request->user()->role !== 'Super Admin', 403, 'Seul un Super Admin peut deverrouiller un compte Super Admin.');

        $user->unlockAccount();
        AuditLog::record($request, 'security.user_unlock', $user);

        return response()->json([
            'message' => 'Compte utilisateur deverrouille.',
            'user' => $user->fresh()->load('location', 'lockedByUser'),
        ]);
    }

    public function indexLoginLogs(Request $request): JsonResponse
    {
        $this->authorizeMenu($request, 'audit', 'read');

        $query = AuditLog::query()
            ->with('user', 'location')
            ->whereIn('action', self::LOGIN_ACTIONS);

        $this->applyListFilters(
            $query,
            $request,
            ['action', 'ip_address'],
            ['created_at', 'action'],
            'created_at',
        );

        if (! blank($request->query('action'))) {
            $query->where('action', $request->query('action'));
        }

        if (! blank($request->query('user_id'))) {
            $query->where('user_id', $request->query('user_id'));
        }

        if (! blank($request->query('from'))) {
            $query->whereDate('created_at', '>=', $request->query('from'));
        }

        if (! blank($request->query('to'))) {
            $query->whereDate('created_at', '<=', $request->query('to'));
        }

        $logs = $query->paginate($this->listLimit($request));

        return response()->json([
            'logs' => $logs->items(),
            'pagination' => $this->paginationMeta($logs),
            'meta' => $this->paginationMeta($logs),
        ]);
    }

    public function indexActionLogs(Request $request): JsonResponse
    {
        $this->authorizeMenu($request, 'audit', 'read');

        $query = AuditLog::query()->with('user', 'location');

        $this->applyListFilters(
            $query,
            $request,
            ['action', 'ip_address'],
            ['created_at', 'action'],
            'created_at',
        );

        if (! blank($request->query('user_id'))) {
            $query->where('user_id', $request->query('user_id'));
        }

        if (! blank($request->query('action'))) {
            $query->where('action', 'like', '%'.$request->query('action').'%');
        }

        if (! blank($request->query('from'))) {
            $query->whereDate('created_at', '>=', $request->query('from'));
        }

        if (! blank($request->query('to'))) {
            $query->whereDate('created_at', '<=', $request->query('to'));
        }

        $logs = $query->paginate($this->listLimit($request));

        return response()->json([
            'logs' => $logs->items(),
            'pagination' => $this->paginationMeta($logs),
            'meta' => $this->paginationMeta($logs),
        ]);
    }

    public function indexIncidents(Request $request): JsonResponse
    {
        $this->authorizeMenu($request, 'audit', 'read');

        $query = SecurityIncident::query()
            ->with('location')
            ->visibleFor($request->user());

        $this->applyListFilters(
            $query,
            $request,
            ['reference', 'title', 'category', 'severity', 'status'],
            ['created_at', 'severity', 'status', 'title'],
            'created_at',
        );

        if (! blank($request->query('status'))) {
            $query->where('status', $request->query('status'));
        }

        if (! blank($request->query('severity'))) {
            $query->where('severity', $request->query('severity'));
        }

        $incidents = $query->paginate($this->listLimit($request));

        return response()->json([
            'incidents' => $incidents->items(),
            'pagination' => $this->paginationMeta($incidents),
            'meta' => $this->paginationMeta($incidents),
        ]);
    }

    public function storeIncident(Request $request): JsonResponse
    {
        $this->authorizeMenu($request, 'audit', 'create');

        $data = $request->validate([
            'location_id' => ['nullable', 'exists:locations,id'],
            'title' => ['required', 'string', 'max:220'],
            'severity' => ['required', Rule::in(['low', 'medium', 'high', 'critical'])],
            'category' => ['nullable', 'string', 'max:100'],
            'description' => ['nullable', 'string'],
            'mitigation' => ['nullable', 'string'],
            'status' => ['required', Rule::in(['open', 'investigating', 'mitigated', 'closed'])],
        ]);

        $data['reference'] = 'INC-'.now()->format('Ymd').'-'.Str::upper(Str::random(5));
        $data['location_id'] = $request->user()->isGlobalAdmin()
            ? ($data['location_id'] ?? $request->user()->location_id)
            : $request->user()->location_id;

        $incident = SecurityIncident::query()->create($data);
        AuditLog::record($request, 'security_incident.create', $incident);

        return response()->json(['incident' => $incident->load('location')], 201);
    }

    public function exportCsv(Request $request, string $type): StreamedResponse|JsonResponse
    {
        $this->authorizeMenu($request, 'audit', 'export');

        if (! in_array($type, ['login-logs', 'action-logs', 'accounts'], true)) {
            return response()->json(['message' => 'Type d export invalide.'], 422);
        }

        $filename = 'securite-'.$type.'-'.now()->format('Ymd-His').'.csv';

        return response()->streamDownload(function () use ($request, $type): void {
            $handle = fopen('php://output', 'w');
            fprintf($handle, chr(0xEF).chr(0xBB).chr(0xBF));

            if ($type === 'accounts') {
                fputcsv($handle, ['ID', 'Nom', 'Email', 'Role', 'Actif', 'Verrouille', 'Echecs', 'Raison', 'Derniere connexion', 'Localisation'], ';');
                User::query()->with('location')->orderBy('name')->chunk(200, function ($users) use ($handle): void {
                    foreach ($users as $user) {
                        fputcsv($handle, [
                            $user->id,
                            $user->name,
                            $user->email,
                            $user->role,
                            $user->is_active ? 'oui' : 'non',
                            $user->locked_at ? 'oui' : 'non',
                            $user->failed_login_attempts,
                            $user->locked_reason,
                            optional($user->last_login_at)?->format('Y-m-d H:i:s'),
                            $user->location?->name,
                        ], ';');
                    }
                });
            } else {
                fputcsv($handle, ['Date', 'Action', 'Utilisateur', 'Email', 'IP', 'User-Agent', 'Localisation', 'Metadonnees'], ';');
                $query = AuditLog::query()->with('user', 'location')->latest();
                if ($type === 'login-logs') {
                    $query->whereIn('action', self::LOGIN_ACTIONS);
                }
                if (! blank($request->query('user_id'))) {
                    $query->where('user_id', $request->query('user_id'));
                }
                if (! blank($request->query('from'))) {
                    $query->whereDate('created_at', '>=', $request->query('from'));
                }
                if (! blank($request->query('to'))) {
                    $query->whereDate('created_at', '<=', $request->query('to'));
                }

                $query->chunk(200, function ($logs) use ($handle): void {
                    foreach ($logs as $log) {
                        fputcsv($handle, [
                            optional($log->created_at)?->format('Y-m-d H:i:s'),
                            $log->action,
                            $log->user?->name,
                            $log->user?->email ?: data_get($log->metadata, 'email'),
                            $log->ip_address,
                            $log->user_agent,
                            $log->location?->name,
                            $log->metadata ? json_encode($log->metadata, JSON_UNESCAPED_UNICODE) : '',
                        ], ';');
                    }
                });
            }

            fclose($handle);
        }, $filename, [
            'Content-Type' => 'text/csv; charset=UTF-8',
        ]);
    }

    public function indexAccessReviews(Request $request): JsonResponse
    {
        $this->authorizeMenu($request, 'audit', 'read');

        $query = AccessReview::query()->with(['user.location', 'reviewer']);

        $this->applyListFilters(
            $query,
            $request,
            ['decision', 'notes'],
            ['created_at', 'reviewed_at', 'decision'],
            'created_at',
        );

        if (! blank($request->query('decision'))) {
            $query->where('decision', $request->query('decision'));
        }

        if (! blank($request->query('user_id'))) {
            $query->where('user_id', $request->query('user_id'));
        }

        $reviews = $query->paginate($this->listLimit($request));

        return response()->json([
            'reviews' => $reviews->items(),
            'pagination' => $this->paginationMeta($reviews),
            'meta' => $this->paginationMeta($reviews),
        ]);
    }

    public function storeAccessReview(Request $request): JsonResponse
    {
        $this->authorizeMenu($request, 'audit', 'approve');

        $data = $request->validate([
            'user_id' => ['required', 'exists:users,id'],
            'decision' => ['required', Rule::in(['pending', 'confirmed', 'revoked', 'adjusted'])],
            'notes' => ['nullable', 'string'],
        ]);

        $review = AccessReview::query()->create([
            ...$data,
            'reviewed_by' => $request->user()->id,
            'reviewed_at' => now(),
        ]);

        if ($data['decision'] === 'revoked') {
            $target = User::query()->find($data['user_id']);
            if ($target && $target->id !== $request->user()->id) {
                $target->lockAccount('Acces revoque suite a revue.', $request->user()->id);
                $target->forceFill(['is_active' => false])->save();
                DB::table('sessions')->where('user_id', $target->id)->delete();
            }
        }

        AuditLog::record($request, 'access_review.create', $review);

        return response()->json(['review' => $review->load('user.location', 'reviewer')], 201);
    }

    public function updateAccessReview(Request $request, AccessReview $review): JsonResponse
    {
        $this->authorizeMenu($request, 'audit', 'approve');

        $data = $request->validate([
            'decision' => ['required', Rule::in(['pending', 'confirmed', 'revoked', 'adjusted'])],
            'notes' => ['nullable', 'string'],
        ]);

        $review->update([
            ...$data,
            'reviewed_by' => $request->user()->id,
            'reviewed_at' => now(),
        ]);

        if ($data['decision'] === 'revoked' && $review->user && $review->user->id !== $request->user()->id) {
            $review->user->lockAccount('Acces revoque suite a revue.', $request->user()->id);
            $review->user->forceFill(['is_active' => false])->save();
            DB::table('sessions')->where('user_id', $review->user->id)->delete();
        }

        AuditLog::record($request, 'access_review.update', $review);

        return response()->json(['review' => $review->fresh()->load('user.location', 'reviewer')]);
    }

    public function indexSessions(Request $request): JsonResponse
    {
        $this->authorizeMenu($request, 'audit', 'read');

        $currentId = $request->session()->getId();
        $query = DB::table('sessions')
            ->whereNotNull('user_id')
            ->orderByDesc('last_activity');

        if (! blank($request->query('user_id'))) {
            $query->where('user_id', $request->query('user_id'));
        }

        $rows = $query->limit($this->listLimit($request))->get();
        $users = User::query()->whereIn('id', $rows->pluck('user_id')->unique()->filter())->get()->keyBy('id');

        $sessions = $rows->map(function ($row) use ($users, $currentId) {
            $user = $users->get($row->user_id);

            return [
                'id' => $row->id,
                'user_id' => $row->user_id,
                'user' => $user ? [
                    'id' => $user->id,
                    'name' => $user->name,
                    'email' => $user->email,
                    'role' => $user->role,
                ] : null,
                'ip_address' => $row->ip_address,
                'user_agent' => $row->user_agent,
                'last_activity' => $row->last_activity
                    ? date('Y-m-d H:i:s', (int) $row->last_activity)
                    : null,
                'is_current' => $row->id === $currentId,
            ];
        })->values();

        return response()->json(['sessions' => $sessions]);
    }

    public function revokeSession(Request $request, string $sessionId): JsonResponse
    {
        $this->authorizeMenu($request, 'audit', 'update');
        abort_if($sessionId === $request->session()->getId(), 422, 'Vous ne pouvez pas revoquer votre session courante ici.');

        $deleted = DB::table('sessions')->where('id', $sessionId)->whereNotNull('user_id')->delete();
        abort_unless($deleted > 0, 404, 'Session introuvable.');

        AuditLog::record($request, 'security.session_revoke', null, ['session_id' => $sessionId]);

        return response()->json(['message' => 'Session revoquee.']);
    }

    public function revokeUserSessions(Request $request, User $user): JsonResponse
    {
        $this->authorizeMenu($request, 'audit', 'update');

        $currentId = $request->session()->getId();
        $query = DB::table('sessions')->where('user_id', $user->id);
        if ($user->id === $request->user()->id) {
            $query->where('id', '!=', $currentId);
        }
        $deleted = $query->delete();
        AuditLog::record($request, 'security.session_revoke_user', $user, ['deleted' => $deleted]);

        return response()->json([
            'message' => $deleted.' session(s) revoquee(s).',
            'deleted' => $deleted,
        ]);
    }

    public function indexAlerts(Request $request): JsonResponse
    {
        $this->authorizeMenu($request, 'audit', 'read');

        $query = CriticalAlert::query()
            ->with('location', 'assignee')
            ->where('module_key', 'audit');

        $this->applyListFilters(
            $query,
            $request,
            ['title', 'message', 'severity', 'status'],
            ['created_at', 'severity', 'status'],
            'created_at',
        );

        if (! blank($request->query('status'))) {
            $query->where('status', $request->query('status'));
        }

        $alerts = $query->paginate($this->listLimit($request));

        return response()->json([
            'alerts' => $alerts->items(),
            'pagination' => $this->paginationMeta($alerts),
            'meta' => $this->paginationMeta($alerts),
        ]);
    }

    public function acknowledgeAlert(Request $request, CriticalAlert $alert): JsonResponse
    {
        $this->authorizeMenu($request, 'audit', 'update');
        abort_unless($alert->module_key === 'audit', 404);

        $alert->update([
            'status' => 'acknowledged',
            'acknowledged_at' => now(),
            'assigned_to' => $alert->assigned_to ?? $request->user()->id,
        ]);
        AuditLog::record($request, 'security.alert_ack', $alert);

        return response()->json(['alert' => $alert->fresh()->load('location', 'assignee')]);
    }
}
