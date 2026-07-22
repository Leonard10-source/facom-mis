<?php

namespace Tests\Feature;

use App\Models\Donor;
use App\Models\Partner;
use App\Models\User;
use Tests\TestCase;

class ProjectsModuleTest extends TestCase
{
    public function test_super_admin_can_view_projects_summary(): void
    {
        $user = User::query()->where('email', 'superadmin@facom.org')->firstOrFail();

        $this->actingAs($user)
            ->getJson('/api/v1/projects/summary')
            ->assertOk()
            ->assertJsonStructure([
                'summary' => [
                    'projects_total',
                    'projects_active',
                    'activities_total',
                    'activities_late',
                    'average_progress',
                    'ending_soon',
                ],
                'statistics',
                'donors',
                'partners',
            ]);
    }

    public function test_super_admin_can_manage_project_activities_and_stakeholders(): void
    {
        $user = User::query()->where('email', 'superadmin@facom.org')->firstOrFail();
        $suffix = now()->format('His');

        $donorId = Donor::query()->value('id') ?: Donor::query()->create([
            'name' => 'Bailleur Test '.$suffix,
            'type' => 'institutional',
        ])->id;

        $partnerId = Partner::query()->value('id') ?: Partner::query()->create([
            'name' => 'Partenaire Test '.$suffix,
            'type' => 'ngo',
        ])->id;

        $projectId = $this->actingAs($user)
            ->postJson('/api/v1/projects', [
                'title' => 'Projet Terrain '.$suffix,
                'objective' => 'Renforcer la resilience communautaire.',
                'start_date' => now()->toDateString(),
                'end_date' => now()->addMonths(8)->toDateString(),
                'planned_budget' => 25000,
                'currency' => 'USD',
                'progress' => 10,
                'status' => 'active',
                'workflow_status' => 'draft',
                'donor_ids' => [$donorId],
                'partner_ids' => [$partnerId],
            ])
            ->assertCreated()
            ->assertJsonPath('project.title', 'Projet Terrain '.$suffix)
            ->json('project.id');

        $this->actingAs($user)
            ->getJson("/api/v1/projects/{$projectId}")
            ->assertOk()
            ->assertJsonPath('project.id', $projectId);

        $activityId = $this->actingAs($user)
            ->postJson("/api/v1/projects/{$projectId}/activities", [
                'title' => 'Mobilisation communautaire '.$suffix,
                'description' => 'Sessions de sensibilisation.',
                'planned_start_date' => now()->toDateString(),
                'planned_end_date' => now()->addWeeks(3)->toDateString(),
                'progress' => 0,
                'status' => 'planned',
            ])
            ->assertCreated()
            ->json('activity.id');

        $this->actingAs($user)
            ->putJson("/api/v1/projects/{$projectId}/activities/{$activityId}", [
                'status' => 'ongoing',
                'progress' => 25,
            ])
            ->assertOk()
            ->assertJsonPath('activity.status', 'ongoing');

        $this->actingAs($user)
            ->getJson('/api/v1/projects/activities?status=ongoing&search='.$suffix)
            ->assertOk()
            ->assertJsonFragment(['id' => $activityId]);

        $this->actingAs($user)
            ->getJson('/api/v1/projects/stakeholders')
            ->assertOk()
            ->assertJsonStructure(['stakeholders', 'donors', 'partners']);
    }
}
