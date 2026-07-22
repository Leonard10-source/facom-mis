<?php

namespace Tests\Feature;

use App\Models\User;
use Tests\TestCase;

class PortalSummaryTest extends TestCase
{
    public function test_super_admin_can_view_portal_summary(): void
    {
        $user = User::query()->where('email', 'superadmin@facom.org')->firstOrFail();

        $this->actingAs($user)
            ->getJson('/api/v1/portal/summary')
            ->assertOk()
            ->assertJsonStructure([
                'pages',
                'posts',
                'contacts',
                'summary' => [
                    'published_pages',
                    'published_posts',
                    'new_contacts',
                    'pending_publications',
                ],
            ]);
    }

    public function test_public_portal_endpoint_is_public(): void
    {
        $this->getJson('/api/public/portal')
            ->assertOk()
            ->assertJsonStructure([
                'pages',
                'posts',
            ]);
    }
}
