<?php

namespace Tests\Feature;

use App\Models\User;
use Tests\TestCase;

class FeedbackSummaryTest extends TestCase
{
    public function test_super_admin_can_view_feedback_summary(): void
    {
        $user = User::query()->where('email', 'superadmin@facom.org')->firstOrFail();

        $this->actingAs($user)
            ->getJson('/api/v1/feedback/summary')
            ->assertOk()
            ->assertJsonStructure([
                'channels',
                'feedback',
                'assignments',
                'resolutions',
                'summary' => [
                    'active_channels',
                    'open_cases',
                    'sensitive_cases',
                    'resolved_cases',
                ],
            ]);
    }

    public function test_super_admin_can_create_feedback_case(): void
    {
        $user = User::query()->where('email', 'superadmin@facom.org')->firstOrFail();

        $this->actingAs($user)
            ->postJson('/api/v1/feedback/cases', [
                'feedback_type' => 'complaint',
                'category' => 'Assistance',
                'priority' => 'high',
                'complainant_name' => 'Participant communautaire',
                'is_anonymous' => false,
                'is_sensitive' => true,
                'summary' => 'Plainte sur le processus de distribution',
                'details' => 'Le comite local demande une verification du ciblage.',
            ])
            ->assertCreated()
            ->assertJsonStructure([
                'feedback' => [
                    'id',
                    'case_number',
                    'feedback_type',
                    'priority',
                    'status',
                    'summary',
                ],
            ]);
    }
}
