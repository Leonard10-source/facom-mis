<?php

namespace App\Services;

use App\Models\Activity;
use App\Models\Beneficiary;
use App\Models\CriticalAlert;
use App\Models\Expense;
use App\Models\Household;
use App\Models\Indicator;
use App\Models\IndicatorAchievement;
use App\Models\InterventionHistory;
use App\Models\Project;
use App\Models\User;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;

class DashboardService
{
    public function dashboard(User $user): array
    {
        return Cache::remember($this->cacheKey('dashboard', $user), now()->addMinutes(5), fn () => $this->dashboardPayload($user));
    }

    public function programSummary(User $user): array
    {
        return Cache::remember($this->cacheKey('program-summary', $user), now()->addMinutes(5), fn () => $this->programSummaryPayload($user));
    }

    private function dashboardPayload(User $user): array
    {
        $projects = Project::query()->visibleFor($user);
        $beneficiaries = Beneficiary::query()->visibleFor($user);
        $activities = Activity::query()
            ->whereHas('project', fn ($query) => $query->visibleFor($user));
        $indicatorBase = Indicator::query()
            ->whereHas('project', fn ($query) => $query->visibleFor($user));
        $expenses = Expense::query()->visibleFor($user);
        $alerts = CriticalAlert::query()
            ->visibleFor($user)
            ->whereIn('status', ['open', 'acknowledged']);

        $kpis = [
            'beneficiaries' => (clone $beneficiaries)->count(),
            'households' => Household::query()->when(! $user->isGlobalAdmin(), fn ($query) => $query->where('location_id', $user->location_id))->count(),
            'active_projects' => (clone $projects)->where('status', 'active')->count(),
            'activities_late' => (clone $activities)->where('status', 'late')->count(),
            'average_project_progress' => round((float) (clone $projects)->avg('progress'), 1),
            'indicator_achievement_rate' => $this->indicatorAchievementRate($indicatorBase),
            'expenses_usd' => round((float) (clone $expenses)->sum('amount_usd'), 2),
            'critical_alerts' => (clone $alerts)->count(),
        ];

        return [
            'kpis' => $kpis,
            // Contrat UI dashboard (aliases stables pour le frontend)
            'metrics' => [
                'beneficiaries' => $kpis['beneficiaries'],
                'beneficiaries_count' => $kpis['beneficiaries'],
                'households' => $kpis['households'],
                'active_projects' => $kpis['active_projects'],
                'projects_count' => $kpis['active_projects'],
                'activities_late' => $kpis['activities_late'],
                'average_project_progress' => $kpis['average_project_progress'],
                'indicator_achievement_rate' => $kpis['indicator_achievement_rate'],
                'budget_total' => $kpis['expenses_usd'],
                'expenses_usd' => $kpis['expenses_usd'],
                'finance_total' => $kpis['expenses_usd'],
                'alerts_count' => $kpis['critical_alerts'],
                'critical_alerts' => $kpis['critical_alerts'],
            ],
            'beneficiaries_by_category' => (clone $beneficiaries)
                ->select('category', DB::raw('count(*) as total'))
                ->groupBy('category')
                ->get(),
            'projects_by_status' => (clone $projects)
                ->select('status', DB::raw('count(*) as total'))
                ->groupBy('status')
                ->get(),
            'recent_interventions' => InterventionHistory::query()
                ->with('beneficiary.location')
                ->whereHas('beneficiary', fn ($query) => $query->visibleFor($user))
                ->latest('intervention_date')
                ->limit(8)
                ->get(),
        ];
    }

    private function programSummaryPayload(User $user): array
    {
        $projects = Project::query()->visibleFor($user);
        $beneficiaries = Beneficiary::query()->visibleFor($user);
        $indicators = Indicator::query()->whereHas('project', fn ($query) => $query->visibleFor($user));

        return [
            'summary' => [
                'projects_total' => (clone $projects)->count(),
                'projects_active' => (clone $projects)->where('status', 'active')->count(),
                'beneficiaries_total' => (clone $beneficiaries)->count(),
                'beneficiaries_approved' => (clone $beneficiaries)->where('workflow_status', 'approved')->count(),
                'indicators_total' => (clone $indicators)->count(),
                'indicator_achievement_rate' => $this->indicatorAchievementRate($indicators),
            ],
            'by_location' => (clone $beneficiaries)
                ->join('locations', 'locations.id', '=', 'beneficiaries.location_id')
                ->select('locations.name as location', DB::raw('count(*) as beneficiaries'))
                ->groupBy('locations.name')
                ->orderBy('locations.name')
                ->get(),
            'projects' => (clone $projects)
                ->withCount('beneficiaries', 'activities', 'indicators')
                ->orderBy('title')
                ->get(),
        ];
    }

    private function indicatorAchievementRate($indicatorBase): float
    {
        $target = (float) (clone $indicatorBase)->sum('target_value');
        $achieved = (float) IndicatorAchievement::query()
            ->whereIn('indicator_id', (clone $indicatorBase)->select('id'))
            ->sum('achieved_value');

        return $target > 0 ? round(($achieved / $target) * 100, 1) : 0.0;
    }

    private function cacheKey(string $scope, User $user): string
    {
        $location = $user->isGlobalAdmin() ? 'global' : (string) $user->location_id;

        return implode(':', ['dashboard', $scope, $user->id, $user->role, $location]);
    }
}
