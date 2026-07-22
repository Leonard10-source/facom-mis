<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\AuditLog;
use App\Models\Indicator;
use App\Models\IndicatorAchievement;
use App\Models\IndicatorTarget;
use App\Models\Project;
use App\Support\AuthorizesMenuAccess;
use App\Support\PaginatesLists;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class MealController extends Controller
{
    use AuthorizesMenuAccess;
    use PaginatesLists;

    public function summary(Request $request): JsonResponse
    {
        $this->authorizeMenu($request, 'meal', 'read');

        $indicatorQuery = Indicator::query()
            ->whereHas('project', fn ($builder) => $builder->visibleFor($request->user()));

        $achievementQuery = IndicatorAchievement::query()
            ->whereHas('indicator.project', fn ($builder) => $builder->visibleFor($request->user()));

        $targetQuery = IndicatorTarget::query()
            ->whereHas('indicator.project', fn ($builder) => $builder->visibleFor($request->user()));

        $indicatorsTotal = (clone $indicatorQuery)->count();
        $quantitativeTotal = (clone $indicatorQuery)->where('type', 'quantitative')->count();
        $qualitativeTotal = (clone $indicatorQuery)->where('type', 'qualitative')->count();
        $achievementsTotal = (clone $achievementQuery)->count();
        $targetsTotal = (clone $targetQuery)->count();
        $projectsCovered = (clone $indicatorQuery)->distinct('project_id')->count('project_id');

        $targetSum = (float) (clone $indicatorQuery)->sum('target_value');
        $achievedSum = (float) (clone $achievementQuery)->sum('achieved_value');
        $achievementRate = $targetSum > 0 ? round(($achievedSum / $targetSum) * 100, 1) : 0.0;

        $withoutAchievements = (clone $indicatorQuery)
            ->whereDoesntHave('achievements')
            ->count();

        $byProject = (clone $indicatorQuery)
            ->leftJoin('projects', 'projects.id', '=', 'indicators.project_id')
            ->selectRaw("COALESCE(projects.title, 'Sans projet') as project_title, count(*) as total")
            ->groupBy('project_title')
            ->orderBy('project_title')
            ->get()
            ->map(fn ($row) => ['project' => $row->project_title, 'total' => (int) $row->total]);

        $byType = (clone $indicatorQuery)
            ->selectRaw('type, count(*) as total')
            ->groupBy('type')
            ->orderBy('type')
            ->get()
            ->map(fn ($row) => ['type' => $row->type, 'total' => (int) $row->total]);

        $recentAchievements = (clone $achievementQuery)
            ->with(['indicator.project', 'location'])
            ->latest('reported_at')
            ->limit(12)
            ->get();

        $indicatorsWithoutData = (clone $indicatorQuery)
            ->with('project')
            ->whereDoesntHave('achievements')
            ->latest()
            ->limit(12)
            ->get();

        $projects = Project::query()
            ->visibleFor($request->user())
            ->orderBy('title')
            ->get(['id', 'title', 'status', 'location_id']);

        return response()->json([
            'summary' => [
                'indicators_total' => $indicatorsTotal,
                'quantitative_total' => $quantitativeTotal,
                'qualitative_total' => $qualitativeTotal,
                'achievements_total' => $achievementsTotal,
                'targets_total' => $targetsTotal,
                'projects_covered' => $projectsCovered,
                'achievement_rate' => $achievementRate,
                'without_achievements' => $withoutAchievements,
                'target_sum' => round($targetSum, 2),
                'achieved_sum' => round($achievedSum, 2),
            ],
            'statistics' => [
                'by_project' => $byProject,
                'by_type' => $byType,
                'recent_achievements' => $recentAchievements,
                'indicators_without_data' => $indicatorsWithoutData,
            ],
            'projects' => $projects,
        ]);
    }

    public function indicators(Request $request): JsonResponse
    {
        $this->authorizeMenu($request, 'meal', 'read');
        $query = Indicator::query()
            ->with('project.location')
            ->withCount('achievements', 'targets')
            ->withSum('achievements', 'achieved_value')
            ->whereHas('project', fn ($builder) => $builder->visibleFor($request->user()));

        $this->applyListFilters(
            $query,
            $request,
            ['code', 'name', 'definition', 'frequency', 'unit'],
            ['created_at', 'updated_at', 'code', 'name', 'target_value'],
            'created_at',
        );

        if (! blank($request->query('project_id'))) {
            $query->where('project_id', $request->query('project_id'));
        }

        if (! blank($request->query('type'))) {
            $query->where('type', $request->query('type'));
        }

        if ($request->boolean('without_achievements')) {
            $query->whereDoesntHave('achievements');
        }

        $indicators = $query->paginate($this->listLimit($request));

        return response()->json([
            'indicators' => $indicators->items(),
            'pagination' => $this->paginationMeta($indicators),
            'meta' => $this->paginationMeta($indicators),
        ]);
    }

    public function showIndicator(Request $request, Indicator $indicator): JsonResponse
    {
        $this->authorizeIndicator($request, $indicator, 'read');

        AuditLog::record($request, 'indicator.view', $indicator);

        return response()->json([
            'indicator' => $indicator->load([
                'project.location',
                'targets.location',
                'achievements' => fn ($query) => $query->with('location')->latest('reported_at')->limit(50),
            ])->loadCount('achievements', 'targets'),
        ]);
    }

    public function storeIndicator(Request $request): JsonResponse
    {
        $this->authorizeMenu($request, 'meal', 'create');

        $data = $this->indicatorData($request);
        $project = Project::query()->visibleFor($request->user())->findOrFail($data['project_id']);
        $indicator = $project->indicators()->create($data);

        AuditLog::record($request, 'indicator.create', $indicator);

        return response()->json(['indicator' => $indicator->load('project')], 201);
    }

    public function updateIndicator(Request $request, Indicator $indicator): JsonResponse
    {
        $this->authorizeIndicator($request, $indicator, 'update');

        $data = $this->indicatorData($request);
        $project = Project::query()->visibleFor($request->user())->findOrFail($data['project_id']);
        $indicator->project()->associate($project);
        $indicator->update($data);
        AuditLog::record($request, 'indicator.update', $indicator);

        return response()->json([
            'indicator' => $indicator->load([
                'project.location',
                'targets.location',
                'achievements' => fn ($query) => $query->with('location')->latest('reported_at')->limit(50),
            ])->loadCount('achievements', 'targets'),
        ]);
    }

    public function destroyIndicator(Request $request, Indicator $indicator): JsonResponse
    {
        $this->authorizeIndicator($request, $indicator, 'delete');
        AuditLog::record($request, 'indicator.delete', $indicator);
        $indicator->delete();

        return response()->json(['message' => 'Indicateur supprime.']);
    }

    public function indexAchievements(Request $request): JsonResponse
    {
        $this->authorizeMenu($request, 'meal', 'read');

        $query = IndicatorAchievement::query()
            ->with(['indicator.project', 'location'])
            ->whereHas('indicator.project', fn ($builder) => $builder->visibleFor($request->user()));

        $this->applyListFilters(
            $query,
            $request,
            ['period', 'comments'],
            ['created_at', 'reported_at', 'achieved_value', 'period'],
            'reported_at',
        );

        if (! blank($request->query('indicator_id'))) {
            $query->where('indicator_id', $request->query('indicator_id'));
        }

        if (! blank($request->query('project_id'))) {
            $query->whereHas('indicator', fn ($builder) => $builder->where('project_id', $request->query('project_id')));
        }

        $achievements = $query->paginate($this->listLimit($request));

        return response()->json([
            'achievements' => $achievements->items(),
            'pagination' => $this->paginationMeta($achievements),
            'meta' => $this->paginationMeta($achievements),
        ]);
    }

    public function storeAchievement(Request $request, Indicator $indicator): JsonResponse
    {
        $this->authorizeMenu($request, 'meal', 'create');
        abort_unless($indicator->project()->visibleFor($request->user())->exists(), 403, 'Projet non autorise.');

        $achievement = $indicator->achievements()->create($this->achievementData($request));

        AuditLog::record($request, 'indicator_achievement.create', $achievement);

        return response()->json(['achievement' => $achievement->load(['indicator.project', 'location'])], 201);
    }

    public function updateAchievement(Request $request, IndicatorAchievement $achievement): JsonResponse
    {
        $this->authorizeMenu($request, 'meal', 'update');
        abort_unless($achievement->indicator->project()->visibleFor($request->user())->exists(), 403, 'Projet non autorise.');

        $achievement->update($this->achievementData($request));
        AuditLog::record($request, 'indicator_achievement.update', $achievement);

        return response()->json(['achievement' => $achievement->refresh()->load(['indicator.project', 'location'])]);
    }

    public function destroyAchievement(Request $request, IndicatorAchievement $achievement): JsonResponse
    {
        $this->authorizeMenu($request, 'meal', 'delete');
        abort_unless($achievement->indicator->project()->visibleFor($request->user())->exists(), 403, 'Projet non autorise.');

        AuditLog::record($request, 'indicator_achievement.delete', $achievement);
        $achievement->delete();

        return response()->json(['message' => 'Realisation supprimee.']);
    }

    public function indexTargets(Request $request): JsonResponse
    {
        $this->authorizeMenu($request, 'meal', 'read');

        $query = IndicatorTarget::query()
            ->with(['indicator.project', 'location'])
            ->whereHas('indicator.project', fn ($builder) => $builder->visibleFor($request->user()));

        $this->applyListFilters(
            $query,
            $request,
            ['period'],
            ['created_at', 'period', 'target_value'],
            'created_at',
        );

        if (! blank($request->query('indicator_id'))) {
            $query->where('indicator_id', $request->query('indicator_id'));
        }

        if (! blank($request->query('project_id'))) {
            $query->whereHas('indicator', fn ($builder) => $builder->where('project_id', $request->query('project_id')));
        }

        $targets = $query->paginate($this->listLimit($request));

        return response()->json([
            'targets' => $targets->items(),
            'pagination' => $this->paginationMeta($targets),
            'meta' => $this->paginationMeta($targets),
        ]);
    }

    public function storeTarget(Request $request): JsonResponse
    {
        $this->authorizeMenu($request, 'meal', 'create');

        $data = $this->targetData($request);
        $indicator = Indicator::query()->findOrFail($data['indicator_id']);
        abort_unless($indicator->project()->visibleFor($request->user())->exists(), 403, 'Projet non autorise.');

        $target = $indicator->targets()->create($data);
        AuditLog::record($request, 'indicator_target.create', $target);

        return response()->json(['target' => $target->load(['indicator.project', 'location'])], 201);
    }

    public function updateTarget(Request $request, IndicatorTarget $target): JsonResponse
    {
        $this->authorizeMenu($request, 'meal', 'update');
        abort_unless($target->indicator->project()->visibleFor($request->user())->exists(), 403, 'Projet non autorise.');

        $data = $this->targetData($request, $target);
        $indicator = Indicator::query()->findOrFail($data['indicator_id']);
        abort_unless($indicator->project()->visibleFor($request->user())->exists(), 403, 'Projet non autorise.');

        $target->update($data);
        AuditLog::record($request, 'indicator_target.update', $target);

        return response()->json(['target' => $target->refresh()->load(['indicator.project', 'location'])]);
    }

    public function destroyTarget(Request $request, IndicatorTarget $target): JsonResponse
    {
        $this->authorizeMenu($request, 'meal', 'delete');
        abort_unless($target->indicator->project()->visibleFor($request->user())->exists(), 403, 'Projet non autorise.');

        AuditLog::record($request, 'indicator_target.delete', $target);
        $target->delete();

        return response()->json(['message' => 'Cible supprimee.']);
    }

    private function indicatorData(Request $request): array
    {
        $data = $request->validate([
            'project_id' => ['required', 'exists:projects,id'],
            'code' => ['required', 'string', 'max:80'],
            'name' => ['required', 'string', 'max:220'],
            'type' => ['required', Rule::in(['quantitative', 'qualitative'])],
            'unit' => ['nullable', 'string', 'max:80'],
            'baseline_value' => ['nullable', 'numeric'],
            'target_value' => ['nullable', 'numeric'],
            'frequency' => ['nullable', 'string', 'max:80'],
            'definition' => ['nullable', 'string'],
        ]);

        abort_if($data['type'] === 'quantitative' && (blank($data['unit'] ?? null) || (float) ($data['target_value'] ?? 0) <= 0), 422, 'Un indicateur quantitatif doit avoir une unite et une cible superieure a zero.');
        abort_if(blank($data['definition'] ?? null), 422, 'La definition de l indicateur est obligatoire pour garantir la qualite MEAL.');

        return $data;
    }

    private function achievementData(Request $request): array
    {
        return $request->validate([
            'period' => ['required', 'string', 'max:80'],
            'achieved_value' => ['required', 'numeric'],
            'reported_at' => ['required', 'date', 'before_or_equal:today'],
            'location_id' => ['nullable', 'exists:locations,id'],
            'comments' => ['nullable', 'string'],
        ]);
    }

    private function targetData(Request $request, ?IndicatorTarget $target = null): array
    {
        $data = $request->validate([
            'indicator_id' => [$target ? 'sometimes' : 'required', 'exists:indicators,id'],
            'period' => ['required', 'string', 'max:80'],
            'target_value' => ['required', 'numeric'],
            'location_id' => ['nullable', 'exists:locations,id'],
        ]);

        if ($target && ! isset($data['indicator_id'])) {
            $data['indicator_id'] = $target->indicator_id;
        }

        return $data;
    }

    private function authorizeIndicator(Request $request, Indicator $indicator, string $ability): void
    {
        $this->authorizeMenu($request, 'meal', $ability);
        abort_unless($indicator->project()->visibleFor($request->user())->exists(), 403, 'Projet non autorise.');
    }
}
