<?php

namespace App\Support;

use App\Models\Budget;
use App\Models\Household;
use App\Models\Project;
use App\Models\User;
use Illuminate\Database\Eloquent\Model;

trait AssertsVisibleRelations
{
    protected function assertVisibleProject(User $user, ?int $projectId): ?Project
    {
        if (! $projectId) {
            return null;
        }

        return Project::query()->visibleFor($user)->findOrFail($projectId);
    }

    protected function assertVisibleHousehold(User $user, ?int $householdId): ?Household
    {
        if (! $householdId) {
            return null;
        }

        $household = Household::query()->findOrFail($householdId);
        abort_if(! $user->isGlobalAdmin() && $household->location_id !== $user->location_id, 403, 'Menage non autorise.');

        return $household;
    }

    protected function assertVisibleBudget(User $user, ?int $budgetId): ?Budget
    {
        if (! $budgetId) {
            return null;
        }

        return Budget::query()->visibleFor($user)->findOrFail($budgetId);
    }

    /**
     * Force les etats d'approbation cote serveur (non forgeables par le client).
     *
     * @param  array<string, mixed>  $data
     * @param  list<string>  $allowed
     * @return array<string, mixed>
     */
    protected function constrainWorkflowStatus(array $data, ?string $current = null, string $default = 'draft', array $allowed = ['draft', 'submitted']): array
    {
        if ($current && ! in_array($current, $allowed, true)) {
            unset($data['workflow_status']);

            return $data;
        }

        $requested = $data['workflow_status'] ?? null;
        $data['workflow_status'] = in_array($requested, $allowed, true) ? $requested : ($current ?? $default);

        return $data;
    }

    /**
     * @param  array<string, mixed>  $data
     * @param  list<string>  $allowed
     * @return array<string, mixed>
     */
    protected function constrainStatus(array $data, string $field, string $default, array $allowed): array
    {
        $status = $data[$field] ?? $default;

        if (! in_array($status, $allowed, true)) {
            $status = $default;
        }

        $data[$field] = $status;

        return $data;
    }
}
