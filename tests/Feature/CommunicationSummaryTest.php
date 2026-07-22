<?php

namespace Tests\Feature;

use App\Models\User;
use Tests\TestCase;

class CommunicationSummaryTest extends TestCase
{
    public function test_super_admin_can_view_communication_summary(): void
    {
        $user = User::query()->where('email', 'superadmin@facom.org')->firstOrFail();

        $this->actingAs($user)
            ->getJson('/api/v1/communication/summary')
            ->assertOk()
            ->assertJsonStructure([
                'groups',
                'messages',
                'announcements',
                'reads',
                'summary' => [
                    'active_groups',
                    'messages_sent',
                    'unread_messages',
                    'published_announcements',
                ],
            ]);
    }

    public function test_super_admin_can_create_internal_message(): void
    {
        $user = User::query()->where('email', 'superadmin@facom.org')->firstOrFail();

        $this->actingAs($user)
            ->postJson('/api/v1/communication/messages', [
                'subject' => 'Coordination terrain',
                'body' => 'Merci de confirmer les points focaux de la semaine.',
                'priority' => 'normal',
                'recipient_role' => 'Manager',
            ])
            ->assertCreated()
            ->assertJsonStructure([
                'message' => [
                    'id',
                    'subject',
                    'body',
                    'priority',
                    'status',
                    'recipients',
                ],
            ]);
    }
}
