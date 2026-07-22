<?php

namespace Tests\Feature;

use App\Models\Location;
use App\Models\User;
use Tests\TestCase;

class CommunicationModuleTest extends TestCase
{
    public function test_super_admin_can_view_communication_summary(): void
    {
        $user = User::query()->where('email', 'superadmin@facom.org')->firstOrFail();

        $this->actingAs($user)
            ->getJson('/api/v1/communication/summary')
            ->assertOk()
            ->assertJsonStructure([
                'summary' => [
                    'active_groups',
                    'groups_total',
                    'messages_sent',
                    'unread_messages',
                    'my_unread',
                    'published_announcements',
                    'draft_announcements',
                    'urgent_messages',
                    'acknowledgement_rate',
                ],
                'statistics' => [
                    'messages_by_priority',
                    'announcements_by_audience',
                    'urgent_messages',
                    'unread_recipients',
                ],
                'groups',
                'users',
            ]);
    }

    public function test_super_admin_can_manage_messages_announcements_groups_and_acknowledgements(): void
    {
        $user = User::query()->where('email', 'superadmin@facom.org')->firstOrFail();
        $suffix = now()->format('His');
        $locationId = Location::query()->value('id');
        $this->assertNotNull($locationId);

        $groupId = $this->actingAs($user)
            ->postJson('/api/v1/communication/groups', [
                'name' => 'Equipe Crise '.$suffix,
                'group_type' => 'crisis',
                'description' => 'Canal urgence',
                'location_id' => $locationId,
                'is_active' => true,
            ])
            ->assertCreated()
            ->assertJsonPath('group.name', 'Equipe Crise '.$suffix)
            ->json('group.id');

        $messageId = $this->actingAs($user)
            ->postJson('/api/v1/communication/messages', [
                'communication_group_id' => $groupId,
                'subject' => 'Alerte interne '.$suffix,
                'body' => 'Contenu du message de test.',
                'priority' => 'urgent',
                'recipient_user_id' => $user->id,
                'location_id' => $locationId,
            ])
            ->assertCreated()
            ->assertJsonPath('message.priority', 'urgent')
            ->json('message.id');

        $recipientId = $this->actingAs($user)
            ->getJson("/api/v1/communication/messages/{$messageId}")
            ->assertOk()
            ->assertJsonPath('message.id', $messageId)
            ->json('message.recipients.0.id');

        $this->assertNotNull($recipientId);

        $this->actingAs($user)
            ->postJson("/api/v1/communication/recipients/{$recipientId}/acknowledge")
            ->assertOk()
            ->assertJsonPath('recipient.status', 'acknowledged');

        $announcementId = $this->actingAs($user)
            ->postJson('/api/v1/communication/announcements', [
                'title' => 'Note de service '.$suffix,
                'content' => 'Contenu annonce interne.',
                'audience' => 'all',
                'priority' => 'high',
                'status' => 'draft',
                'location_id' => $locationId,
            ])
            ->assertCreated()
            ->json('announcement.id');

        $this->actingAs($user)
            ->putJson("/api/v1/communication/announcements/{$announcementId}", [
                'title' => 'Note de service '.$suffix,
                'content' => 'Contenu annonce interne.',
                'audience' => 'all',
                'priority' => 'high',
                'status' => 'published',
                'location_id' => $locationId,
            ])
            ->assertOk()
            ->assertJsonPath('announcement.status', 'published');

        $this->actingAs($user)
            ->postJson("/api/v1/communication/announcements/{$announcementId}/acknowledge")
            ->assertOk()
            ->assertJsonPath('read.status', 'acknowledged');

        $this->actingAs($user)
            ->getJson('/api/v1/communication/messages?priority=urgent&search='.$suffix)
            ->assertOk()
            ->assertJsonFragment(['id' => $messageId]);

        $this->actingAs($user)
            ->getJson('/api/v1/communication/groups?search='.$suffix)
            ->assertOk()
            ->assertJsonFragment(['id' => $groupId]);
    }
}
