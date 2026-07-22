<?php

namespace Tests\Feature;

use App\Models\User;
use Tests\TestCase;

class WorkflowSummaryTest extends TestCase
{
    public function test_super_admin_can_view_workflow_summary(): void
    {
        $user = User::query()->where('email', 'superadmin@facom.org')->firstOrFail();

        $this->actingAs($user)
            ->getJson('/api/v1/workflow/summary')
            ->assertOk()
            ->assertJsonStructure([
                'definitions',
                'requests',
                'decisions',
                'summary' => [
                    'active_workflows',
                    'pending_requests',
                    'approved_requests',
                    'rejected_requests',
                ],
            ]);
    }

    public function test_super_admin_can_create_approval_request(): void
    {
        $user = User::query()->where('email', 'superadmin@facom.org')->firstOrFail();

        $this->actingAs($user)
            ->postJson('/api/v1/workflow/requests', [
                'module_key' => 'finance',
                'record_type' => 'expense',
                'record_id' => 1,
                'title' => 'Validation depense terrain',
                'justification' => 'Depense a verifier avant paiement.',
            ])
            ->assertCreated()
            ->assertJsonStructure([
                'request' => [
                    'id',
                    'module_key',
                    'record_type',
                    'title',
                    'status',
                    'submitted_at',
                ],
            ]);
    }
}
