<?php

namespace Tests\Feature;

use App\Models\User;
use Tests\TestCase;

class TrainingSummaryTest extends TestCase
{
    public function test_super_admin_can_view_training_summary(): void
    {
        $user = User::query()->where('email', 'superadmin@facom.org')->firstOrFail();

        $this->actingAs($user)
            ->getJson('/api/v1/training/summary')
            ->assertOk()
            ->assertJsonStructure([
                'sessions',
                'participants',
                'certificates',
                'summary' => [
                    'sessions_total',
                    'completed_sessions',
                    'participants_total',
                    'certificates_issued',
                ],
            ]);
    }

    public function test_training_certificate_requires_completed_session_and_attendance(): void
    {
        $user = User::query()->where('email', 'superadmin@facom.org')->firstOrFail();
        $suffix = uniqid();

        $sessionId = $this->actingAs($user)
            ->postJson('/api/v1/training/sessions', [
                'title' => 'Formation protection '.$suffix,
                'topic' => 'Protection',
                'facilitator' => 'Equipe FACOM',
                'starts_at' => now()->toDateString(),
                'ends_at' => now()->toDateString(),
                'venue' => 'Salle FACOM',
                'target_participants' => 20,
                'status' => 'completed',
                'workflow_status' => 'draft',
            ])
            ->assertCreated()
            ->json('session.id');

        $participantId = $this->actingAs($user)
            ->postJson("/api/v1/training/sessions/{$sessionId}/participants", [
                'participant_type' => 'external',
                'full_name' => 'Participant Formation '.$suffix,
                'organization' => 'FACOM',
                'role' => 'Agent communautaire',
                'status' => 'registered',
            ])
            ->assertCreated()
            ->json('participant.id');

        $this->actingAs($user)
            ->postJson("/api/v1/training/participants/{$participantId}/certificates")
            ->assertStatus(422);

        $this->actingAs($user)
            ->postJson("/api/v1/training/participants/{$participantId}/attendances", [
                'attendance_date' => now()->toDateString(),
                'status' => 'present',
                'notes' => 'Presence confirmee.',
            ])
            ->assertCreated();

        $this->actingAs($user)
            ->postJson("/api/v1/training/participants/{$participantId}/certificates")
            ->assertCreated()
            ->assertJsonPath('certificate.status', 'issued');

        $this->actingAs($user)
            ->postJson("/api/v1/training/participants/{$participantId}/certificates")
            ->assertStatus(422);

        $this->actingAs($user)
            ->putJson("/api/v1/training/sessions/{$sessionId}", [
                'title' => 'Formation protection mise a jour '.$suffix,
                'topic' => 'Protection',
                'facilitator' => 'Equipe FACOM',
                'starts_at' => now()->toDateString(),
                'ends_at' => now()->toDateString(),
                'venue' => 'Salle FACOM',
                'target_participants' => 20,
                'status' => 'completed',
                'workflow_status' => 'draft',
            ])
            ->assertOk()
            ->assertJsonPath('session.title', 'Formation protection mise a jour '.$suffix);

        $this->actingAs($user)
            ->deleteJson("/api/v1/training/sessions/{$sessionId}")
            ->assertOk()
            ->assertJsonPath('action', 'archived');
    }
}
