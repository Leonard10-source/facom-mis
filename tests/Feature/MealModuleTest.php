<?php

namespace Tests\Feature;

use App\Models\Location;
use App\Models\Project;
use App\Models\User;
use Tests\TestCase;

class MealModuleTest extends TestCase
{
    public function test_super_admin_can_view_meal_summary(): void
    {
        $user = User::query()->where('email', 'superadmin@facom.org')->firstOrFail();

        $this->actingAs($user)
            ->getJson('/api/v1/meal/summary')
            ->assertOk()
            ->assertJsonStructure([
                'summary' => [
                    'indicators_total',
                    'quantitative_total',
                    'qualitative_total',
                    'achievements_total',
                    'targets_total',
                    'projects_covered',
                    'achievement_rate',
                    'without_achievements',
                    'target_sum',
                    'achieved_sum',
                ],
                'statistics' => [
                    'by_project',
                    'by_type',
                    'recent_achievements',
                    'indicators_without_data',
                ],
                'projects',
            ]);
    }

    public function test_super_admin_can_manage_indicators_achievements_and_targets(): void
    {
        $user = User::query()->where('email', 'superadmin@facom.org')->firstOrFail();
        $suffix = now()->format('His');
        $locationId = Location::query()->value('id');
        $this->assertNotNull($locationId);

        $projectId = Project::query()->visibleFor($user)->value('id');
        if (! $projectId) {
            $projectId = $this->actingAs($user)
                ->postJson('/api/v1/projects', [
                    'title' => 'Projet MEAL '.$suffix,
                    'objective' => 'Suivi evaluation test.',
                    'start_date' => now()->toDateString(),
                    'end_date' => now()->addMonths(6)->toDateString(),
                    'planned_budget' => 12000,
                    'currency' => 'USD',
                    'progress' => 0,
                    'status' => 'active',
                    'workflow_status' => 'draft',
                ])
                ->assertCreated()
                ->json('project.id');
        }

        $indicatorId = $this->actingAs($user)
            ->postJson('/api/v1/meal/indicators', [
                'project_id' => $projectId,
                'code' => 'IND-'.$suffix,
                'name' => 'Menages appuyes '.$suffix,
                'type' => 'quantitative',
                'unit' => 'menages',
                'baseline_value' => 10,
                'target_value' => 100,
                'frequency' => 'trimestriel',
                'definition' => 'Nombre de menages ayant recu un appui pendant la periode.',
            ])
            ->assertCreated()
            ->assertJsonPath('indicator.code', 'IND-'.$suffix)
            ->json('indicator.id');

        $this->actingAs($user)
            ->getJson("/api/v1/meal/indicators/{$indicatorId}")
            ->assertOk()
            ->assertJsonPath('indicator.id', $indicatorId);

        $achievementId = $this->actingAs($user)
            ->postJson("/api/v1/meal/indicators/{$indicatorId}/achievements", [
                'period' => '2026-T1',
                'achieved_value' => 35,
                'reported_at' => now()->toDateString(),
                'location_id' => $locationId,
                'comments' => 'Saisie terrain '.$suffix,
            ])
            ->assertCreated()
            ->json('achievement.id');

        $this->actingAs($user)
            ->putJson("/api/v1/meal/achievements/{$achievementId}", [
                'period' => '2026-T1',
                'achieved_value' => 40,
                'reported_at' => now()->toDateString(),
                'location_id' => $locationId,
                'comments' => 'Correction '.$suffix,
            ])
            ->assertOk()
            ->assertJsonPath('achievement.achieved_value', '40.00');

        $this->actingAs($user)
            ->getJson('/api/v1/meal/achievements?search='.$suffix)
            ->assertOk()
            ->assertJsonFragment(['id' => $achievementId]);

        $targetId = $this->actingAs($user)
            ->postJson('/api/v1/meal/targets', [
                'indicator_id' => $indicatorId,
                'period' => '2026-T2',
                'target_value' => 50,
                'location_id' => $locationId,
            ])
            ->assertCreated()
            ->json('target.id');

        $this->actingAs($user)
            ->putJson("/api/v1/meal/targets/{$targetId}", [
                'period' => '2026-T2',
                'target_value' => 55,
                'location_id' => $locationId,
            ])
            ->assertOk()
            ->assertJsonPath('target.target_value', '55.00');

        $this->actingAs($user)
            ->getJson('/api/v1/meal/targets?project_id='.$projectId)
            ->assertOk()
            ->assertJsonFragment(['id' => $targetId]);

        $this->actingAs($user)
            ->getJson('/api/v1/meal/indicators?type=quantitative&search='.$suffix)
            ->assertOk()
            ->assertJsonFragment(['id' => $indicatorId]);
    }
}
