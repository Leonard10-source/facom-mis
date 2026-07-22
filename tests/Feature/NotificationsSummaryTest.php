<?php

namespace Tests\Feature;

use App\Models\User;
use Tests\TestCase;

class NotificationsSummaryTest extends TestCase
{
    public function test_super_admin_can_view_notifications_summary(): void
    {
        $user = User::query()->where('email', 'superadmin@facom.org')->firstOrFail();

        $this->actingAs($user)
            ->getJson('/api/v1/notifications/summary')
            ->assertOk()
            ->assertJsonStructure([
                'rules',
                'alerts',
                'deliveries',
                'summary' => [
                    'active_rules',
                    'open_alerts',
                    'critical_alerts',
                    'failed_deliveries',
                ],
            ]);
    }

    public function test_super_admin_can_create_critical_alert(): void
    {
        $user = User::query()->where('email', 'superadmin@facom.org')->firstOrFail();

        $this->actingAs($user)
            ->postJson('/api/v1/notifications/alerts', [
                'module_key' => 'finance',
                'title' => 'Depassement budgetaire critique',
                'message' => 'Une ligne budgetaire a depasse le seuil autorise.',
                'severity' => 'critical',
            ])
            ->assertCreated()
            ->assertJsonStructure([
                'alert' => [
                    'id',
                    'module_key',
                    'title',
                    'severity',
                    'status',
                    'deliveries',
                ],
            ]);
    }
}
