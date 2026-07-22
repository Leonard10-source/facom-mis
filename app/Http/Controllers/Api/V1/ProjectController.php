<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\Activity;
use App\Models\AuditLog;
use App\Models\Donor;
use App\Models\Partner;
use App\Models\Project;
use App\Support\AuthorizesMenuAccess;
use App\Support\PaginatesLists;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

class ProjectController extends Controller
{
    use AuthorizesMenuAccess;
    use PaginatesLists;

    public function summary(Request $request): JsonResponse
    {
        $this->authorizeMenu($request, 'projects', 'read');

        $query = Project::query()->visibleFor($request->user());
        $activityQuery = Activity::query()->whereHas('project', fn ($builder) => $builder->visibleFor($request->user()));

        $total = (clone $query)->count();
        $active = (clone $query)->where('status', 'active')->count();
        $paused = (clone $query)->where('status', 'paused')->count();
        $completed = (clone $query)->whereIn('status', ['completed', 'closed'])->count();
        $draft = (clone $query)->where('status', 'draft')->count();
        $activitiesTotal = (clone $activityQuery)->count();
        $activitiesLate = (clone $activityQuery)->where('status', 'late')->count();
        $activitiesOngoing = (clone $activityQuery)->where('status', 'ongoing')->count();
        $averageProgress = (clone $query)->avg('progress');
        $budgetTotal = (clone $query)->sum('planned_budget');

        $endingSoon = (clone $query)
            ->whereNotNull('end_date')
            ->whereDate('end_date', '>=', now()->toDateString())
            ->whereDate('end_date', '<=', now()->addDays(60)->toDateString())
            ->whereIn('status', ['active', 'paused'])
            ->with('location')
            ->orderBy('end_date')
            ->limit(12)
            ->get();

        $lowProgress = (clone $query)
            ->where('status', 'active')
            ->where('progress', '<', 40)
            ->with('location')
            ->orderBy('progress')
            ->limit(12)
            ->get();

        $byStatus = (clone $query)
            ->selectRaw('status, count(*) as total')
            ->groupBy('status')
            ->orderBy('status')
            ->get()
            ->map(fn ($row) => ['status' => $row->status, 'total' => (int) $row->total]);

        $byLocation = (clone $query)
            ->leftJoin('locations', 'locations.id', '=', 'projects.location_id')
            ->selectRaw("COALESCE(locations.name, 'Global / non affecte') as location_label, count(*) as total")
            ->groupBy('location_label')
            ->orderBy('location_label')
            ->get()
            ->map(fn ($row) => ['location' => $row->location_label, 'total' => (int) $row->total]);

        return response()->json([
            'summary' => [
                'projects_total' => $total,
                'projects_active' => $active,
                'projects_paused' => $paused,
                'projects_completed' => $completed,
                'projects_draft' => $draft,
                'activities_total' => $activitiesTotal,
                'activities_late' => $activitiesLate,
                'activities_ongoing' => $activitiesOngoing,
                'average_progress' => $averageProgress !== null ? round((float) $averageProgress, 1) : 0,
                'planned_budget_total' => round((float) $budgetTotal, 2),
                'ending_soon' => $endingSoon->count(),
                'low_progress' => $lowProgress->count(),
            ],
            'statistics' => [
                'by_status' => $byStatus,
                'by_location' => $byLocation,
                'ending_soon' => $endingSoon,
                'low_progress' => $lowProgress,
            ],
            'donors' => Donor::query()->orderBy('name')->limit(100)->get(['id', 'name', 'type']),
            'partners' => Partner::query()->visibleFor($request->user())->orderBy('name')->limit(100)->get(['id', 'name', 'type']),
        ]);
    }

    public function index(Request $request): JsonResponse
    {
        $this->authorizeMenu($request, 'projects', 'read');
        $query = Project::query()
            ->with('location', 'donors', 'partners')
            ->withCount('activities', 'beneficiaries', 'indicators')
            ->visibleFor($request->user());

        if ($status = $request->query('status')) {
            $query->where('status', $status);
        }

        $this->applyListFilters(
            $query,
            $request,
            ['title', 'code', 'objective'],
            ['created_at', 'updated_at', 'status', 'workflow_status', 'title', 'code', 'progress', 'start_date', 'end_date'],
            'created_at',
        );

        $projects = $query->paginate($this->listLimit($request));

        return response()->json([
            'projects' => $projects->items(),
            'pagination' => $this->paginationMeta($projects),
            'meta' => $this->paginationMeta($projects),
        ]);
    }

    public function show(Request $request, Project $project): JsonResponse
    {
        $this->authorizeProject($request, $project, 'read');

        AuditLog::record($request, 'project.view', $project);

        return response()->json([
            'project' => $project->load([
                'location',
                'donors',
                'partners',
                'activities' => fn ($query) => $query->latest(),
            ])->loadCount('activities', 'beneficiaries', 'indicators'),
        ]);
    }

    public function store(Request $request): JsonResponse
    {
        $this->authorizeMenu($request, 'projects', 'create');

        $data = $this->projectData($request);
        $data['code'] = $data['code'] ?? 'PRJ-'.now()->format('Ymd').'-'.Str::upper(Str::random(4));
        $data['location_id'] = $request->user()->isGlobalAdmin() ? ($data['location_id'] ?? null) : $request->user()->location_id;

        $project = Project::query()->create($data);
        $this->syncStakeholders($request, $project);
        AuditLog::record($request, 'project.create', $project);

        return response()->json(['project' => $project->load('location', 'donors', 'partners')], 201);
    }

    public function update(Request $request, Project $project): JsonResponse
    {
        $this->authorizeProject($request, $project, 'update');

        $data = $this->projectData($request, $project);
        $data['location_id'] = $request->user()->isGlobalAdmin() ? ($data['location_id'] ?? null) : $project->location_id;

        $project->update($data);
        $this->syncStakeholders($request, $project);
        AuditLog::record($request, 'project.update', $project);

        return response()->json(['project' => $project->load('location', 'donors', 'partners', 'activities')]);
    }

    public function destroy(Request $request, Project $project): JsonResponse
    {
        $this->authorizeProject($request, $project, 'delete');
        AuditLog::record($request, 'project.delete', $project);
        $project->delete();

        return response()->json(['message' => 'Projet supprime.']);
    }

    public function indexActivities(Request $request): JsonResponse
    {
        $this->authorizeMenu($request, 'projects', 'read');

        $query = Activity::query()
            ->with('project.location')
            ->whereHas('project', fn ($builder) => $builder->visibleFor($request->user()));

        if ($status = $request->query('status')) {
            $query->where('status', $status);
        }

        if ($projectId = $request->query('project_id')) {
            $query->where('project_id', $projectId);
        }

        $this->applyListFilters(
            $query,
            $request,
            ['title', 'description', 'status'],
            ['created_at', 'planned_start_date', 'planned_end_date', 'progress', 'status'],
            'planned_start_date',
        );

        $activities = $query->paginate($this->listLimit($request));

        return response()->json([
            'activities' => $activities->items(),
            'pagination' => $this->paginationMeta($activities),
            'meta' => $this->paginationMeta($activities),
        ]);
    }

    public function activities(Request $request, Project $project): JsonResponse
    {
        $this->authorizeProject($request, $project, 'read');

        return response()->json([
            'activities' => $project->activities()->latest()->get(),
        ]);
    }

    public function storeActivity(Request $request, Project $project): JsonResponse
    {
        $this->authorizeProject($request, $project, 'create');

        $activity = $project->activities()->create($this->activityData($request));
        AuditLog::record($request, 'activity.create', $activity);

        return response()->json(['activity' => $activity->load('project')], 201);
    }

    public function updateActivity(Request $request, Project $project, Activity $activity): JsonResponse
    {
        $this->authorizeProject($request, $project, 'update');
        abort_unless((int) $activity->project_id === (int) $project->id, 404);

        $activity->update($this->activityData($request, true));
        AuditLog::record($request, 'activity.update', $activity);

        return response()->json(['activity' => $activity->refresh()->load('project')]);
    }

    public function stakeholders(Request $request): JsonResponse
    {
        $this->authorizeMenu($request, 'projects', 'read');

        $projects = Project::query()
            ->with('donors', 'partners', 'location')
            ->visibleFor($request->user())
            ->latest()
            ->limit(100)
            ->get();

        $donorLinks = $projects->flatMap(fn (Project $project) => $project->donors->map(fn (Donor $donor) => [
            'id' => $donor->id.'-'.$project->id,
            'type' => 'donor',
            'name' => $donor->name,
            'entity_type' => $donor->type,
            'project_id' => $project->id,
            'project_title' => $project->title,
            'funding_amount' => $donor->pivot?->funding_amount,
            'currency' => $donor->pivot?->currency,
        ]))->values();

        $partnerLinks = $projects->flatMap(fn (Project $project) => $project->partners->map(fn (Partner $partner) => [
            'id' => $partner->id.'-'.$project->id,
            'type' => 'partner',
            'name' => $partner->name,
            'entity_type' => $partner->type,
            'project_id' => $project->id,
            'project_title' => $project->title,
            'role' => $partner->pivot?->role,
        ]))->values();

        return response()->json([
            'stakeholders' => $donorLinks->concat($partnerLinks)->values(),
            'donors' => Donor::query()->orderBy('name')->limit(100)->get(['id', 'name', 'type']),
            'partners' => Partner::query()->visibleFor($request->user())->orderBy('name')->limit(100)->get(['id', 'name', 'type']),
        ]);
    }

    private function projectData(Request $request, ?Project $project = null): array
    {
        $data = $request->validate([
            'code' => ['nullable', 'string', 'max:80', Rule::unique('projects', 'code')->ignore($project)],
            'location_id' => ['nullable', 'exists:locations,id'],
            'title' => ['required', 'string', 'max:220'],
            'objective' => ['nullable', 'string'],
            'smart_objectives' => ['nullable', 'string'],
            'start_date' => ['nullable', 'date'],
            'end_date' => ['nullable', 'date', 'after_or_equal:start_date'],
            'planned_budget' => ['nullable', 'numeric', 'min:0'],
            'currency' => ['required', Rule::in(['USD', 'CDF'])],
            'progress' => ['nullable', 'integer', 'between:0,100'],
            'status' => ['required', Rule::in(['draft', 'active', 'paused', 'completed', 'closed'])],
            'workflow_status' => ['required', Rule::in(['draft', 'submitted', 'validated', 'approved', 'rejected', 'archived'])],
            'donor_ids' => ['nullable', 'array'],
            'donor_ids.*' => ['integer', 'exists:donors,id'],
            'partner_ids' => ['nullable', 'array'],
            'partner_ids.*' => ['integer', 'exists:partners,id'],
        ]);

        $objective = $data['objective'] ?? $project?->objective;
        $startDate = $data['start_date'] ?? optional($project?->start_date)->format('Y-m-d');
        $endDate = $data['end_date'] ?? optional($project?->end_date)->format('Y-m-d');
        $plannedBudget = $data['planned_budget'] ?? $project?->planned_budget;
        $progress = $data['progress'] ?? $project?->progress ?? 0;

        abort_if(($data['workflow_status'] ?? null) === 'approved' && (blank($objective) || blank($startDate) || blank($endDate) || (float) ($plannedBudget ?? 0) <= 0), 422, 'Un projet approuve doit avoir un objectif, des dates et un budget.');
        abort_if(in_array($data['status'] ?? null, ['completed', 'closed'], true) && (int) $progress < 100, 422, 'Un projet termine ou cloture doit etre a 100% de progression.');

        unset($data['donor_ids'], $data['partner_ids']);

        return $data;
    }

    private function activityData(Request $request, bool $partial = false): array
    {
        return $request->validate([
            'location_id' => ['nullable', 'exists:locations,id'],
            'title' => [$partial ? 'sometimes' : 'required', 'string', 'max:220'],
            'description' => ['nullable', 'string'],
            'planned_start_date' => ['nullable', 'date'],
            'planned_end_date' => ['nullable', 'date', 'after_or_equal:planned_start_date'],
            'actual_start_date' => ['nullable', 'date'],
            'actual_end_date' => ['nullable', 'date', 'after_or_equal:actual_start_date'],
            'progress' => ['nullable', 'integer', 'between:0,100'],
            'status' => [$partial ? 'sometimes' : 'required', Rule::in(['planned', 'ongoing', 'late', 'completed', 'cancelled'])],
        ]);
    }

    private function syncStakeholders(Request $request, Project $project): void
    {
        if ($request->exists('donor_ids')) {
            $donorIds = collect($request->input('donor_ids', []))->filter()->unique()->values();
            $sync = [];
            foreach ($donorIds as $donorId) {
                $sync[$donorId] = [
                    'funding_amount' => 0,
                    'currency' => $project->currency ?: 'USD',
                ];
            }
            $project->donors()->sync($sync);
        }

        if ($request->exists('partner_ids')) {
            $partnerIds = collect($request->input('partner_ids', []))->filter()->unique()->values();
            $sync = [];
            foreach ($partnerIds as $partnerId) {
                $sync[$partnerId] = ['role' => 'implementing'];
            }
            $project->partners()->sync($sync);
        }
    }

    private function authorizeProject(Request $request, Project $project, string $ability): void
    {
        $this->authorizeMenu($request, 'projects', $ability);
        abort_if(! $request->user()->isGlobalAdmin() && $project->location_id !== $request->user()->location_id, 403, 'Localisation non autorisee.');
    }
}
