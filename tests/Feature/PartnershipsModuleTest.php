<?php

namespace Tests\Feature;

use App\Models\Location;
use App\Models\User;
use Tests\TestCase;

class PartnershipsModuleTest extends TestCase
{
    public function test_super_admin_can_view_partnerships_summary(): void
    {
        $user = User::query()->where('email', 'superadmin@facom.org')->firstOrFail();

        $this->actingAs($user)
            ->getJson('/api/v1/partnerships/summary')
            ->assertOk()
            ->assertJsonStructure([
                'summary' => [
                    'partners_total',
                    'contacts_total',
                    'agreements_total',
                    'active_agreements',
                    'pending_agreements',
                    'ending_soon',
                    'agreements_value_usd',
                    'donors_total',
                ],
                'statistics' => [
                    'by_type',
                    'ending_soon',
                    'pending_agreements',
                    'recent_partners',
                ],
                'projects',
                'donors',
            ]);
    }

    public function test_super_admin_can_manage_partners_contacts_agreements_and_donors(): void
    {
        $user = User::query()->where('email', 'superadmin@facom.org')->firstOrFail();
        $suffix = now()->format('His');
        $locationId = Location::query()->value('id');
        $this->assertNotNull($locationId);

        $partnerId = $this->actingAs($user)
            ->postJson('/api/v1/partnerships/partners', [
                'name' => 'Ambassade Test '.$suffix,
                'type' => 'embassy',
                'contact_name' => 'Attache Cooperation',
                'email' => 'coop'.$suffix.'@example.org',
                'phone' => '0800111222',
                'location_id' => $locationId,
            ])
            ->assertCreated()
            ->assertJsonPath('partner.type', 'embassy')
            ->json('partner.id');

        $this->actingAs($user)
            ->getJson("/api/v1/partnerships/partners/{$partnerId}")
            ->assertOk()
            ->assertJsonPath('partner.id', $partnerId);

        $contactId = $this->actingAs($user)
            ->postJson("/api/v1/partnerships/partners/{$partnerId}/contacts", [
                'name' => 'Conseiller '.$suffix,
                'position' => 'Conseiller politique',
                'email' => 'conseiller'.$suffix.'@example.org',
                'is_primary' => true,
            ])
            ->assertCreated()
            ->json('contact.id');

        $this->actingAs($user)
            ->getJson('/api/v1/partnerships/contacts?search='.$suffix)
            ->assertOk()
            ->assertJsonFragment(['id' => $contactId]);

        $agreementId = $this->actingAs($user)
            ->postJson('/api/v1/partnerships/agreements', [
                'partner_id' => $partnerId,
                'title' => 'Protocole cooperation '.$suffix,
                'agreement_type' => 'protocol',
                'start_date' => now()->toDateString(),
                'end_date' => now()->addDays(45)->toDateString(),
                'value_amount' => 25000,
                'currency' => 'USD',
                'status' => 'active',
                'workflow_status' => 'submitted',
            ])
            ->assertCreated()
            ->assertJsonPath('agreement.title', 'Protocole cooperation '.$suffix)
            ->json('agreement.id');

        $this->actingAs($user)
            ->putJson("/api/v1/partnerships/agreements/{$agreementId}", [
                'partner_id' => $partnerId,
                'title' => 'Protocole cooperation '.$suffix,
                'agreement_type' => 'protocol',
                'start_date' => now()->toDateString(),
                'end_date' => now()->addDays(45)->toDateString(),
                'value_amount' => 25000,
                'currency' => 'USD',
                'status' => 'active',
                'workflow_status' => 'approved',
            ])
            ->assertOk()
            ->assertJsonPath('agreement.workflow_status', 'approved');

        $this->actingAs($user)
            ->getJson('/api/v1/partnerships/agreements?ending_soon=1&search='.$suffix)
            ->assertOk()
            ->assertJsonFragment(['id' => $agreementId]);

        $donorId = $this->actingAs($user)
            ->postJson('/api/v1/partnerships/donors', [
                'name' => 'Bailleur Test '.$suffix,
                'type' => 'institutional',
                'country' => 'Belgique',
                'email' => 'donor'.$suffix.'@example.org',
            ])
            ->assertCreated()
            ->json('donor.id');

        $this->actingAs($user)
            ->getJson('/api/v1/partnerships/donors?search='.$suffix)
            ->assertOk()
            ->assertJsonFragment(['id' => $donorId]);

        $this->actingAs($user)
            ->getJson('/api/v1/partnerships/partners?type=embassy&search='.$suffix)
            ->assertOk()
            ->assertJsonFragment(['id' => $partnerId]);
    }
}
