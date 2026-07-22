<?php

namespace Tests\Feature;

use App\Models\Location;
use App\Models\User;
use App\Models\VulnerabilityCategory;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class BeneficiariesModuleTest extends TestCase
{
    public function test_super_admin_can_view_beneficiaries_summary(): void
    {
        $user = User::query()->where('email', 'superadmin@facom.org')->firstOrFail();

        $this->actingAs($user)
            ->getJson('/api/v1/beneficiaries/summary')
            ->assertOk()
            ->assertJsonStructure([
                'summary' => [
                    'beneficiaries_total',
                    'consent_granted',
                    'consent_pending',
                    'consent_refused',
                    'with_project',
                    'with_vulnerabilities',
                    'pending_documents',
                    'households_total',
                ],
                'statistics' => [
                    'by_category',
                    'by_location',
                    'pending_consent',
                    'pending_documents',
                ],
                'vulnerability_categories',
            ]);
    }

    public function test_super_admin_can_manage_beneficiaries_households_and_documents(): void
    {
        Storage::fake('local');

        $user = User::query()->where('email', 'superadmin@facom.org')->firstOrFail();
        $suffix = now()->format('His');
        $locationId = Location::query()->value('id');
        $this->assertNotNull($locationId);

        $categoryId = VulnerabilityCategory::query()->value('id') ?: VulnerabilityCategory::query()->create([
            'code' => 'VUL-'.$suffix,
            'name' => 'Vulnerabilite Test '.$suffix,
            'description' => 'Categorie de test',
        ])->id;

        $householdId = $this->actingAs($user)
            ->postJson('/api/v1/beneficiaries/households', [
                'location_id' => $locationId,
                'head_name' => 'Chef Menage '.$suffix,
                'size' => 4,
                'address' => 'Quartier Test',
                'vulnerability_score' => 35,
            ])
            ->assertCreated()
            ->assertJsonPath('household.head_name', 'Chef Menage '.$suffix)
            ->json('household.id');

        $beneficiaryId = $this->actingAs($user)
            ->postJson('/api/v1/beneficiaries', [
                'first_name' => 'Amina',
                'last_name' => 'Test'.$suffix,
                'category' => 'individual',
                'location_id' => $locationId,
                'household_id' => $householdId,
                'consent_status' => 'pending',
                'workflow_status' => 'draft',
                'gender' => 'F',
                'phone' => '0800000000',
                'vulnerability_category_ids' => [$categoryId],
            ])
            ->assertCreated()
            ->assertJsonPath('beneficiary.first_name', 'Amina')
            ->json('beneficiary.id');

        $this->actingAs($user)
            ->getJson("/api/v1/beneficiaries/{$beneficiaryId}")
            ->assertOk()
            ->assertJsonPath('beneficiary.id', $beneficiaryId);

        $this->actingAs($user)
            ->putJson("/api/v1/beneficiaries/{$beneficiaryId}", [
                'first_name' => 'Amina',
                'last_name' => 'Test'.$suffix,
                'category' => 'individual',
                'location_id' => $locationId,
                'household_id' => $householdId,
                'consent_status' => 'granted',
                'workflow_status' => 'draft',
                'gender' => 'F',
                'phone' => '0800000000',
                'vulnerability_category_ids' => [$categoryId],
            ])
            ->assertOk()
            ->assertJsonPath('beneficiary.consent_status', 'granted');

        $this->actingAs($user)
            ->getJson('/api/v1/beneficiaries?consent_status=granted&search=Test'.$suffix)
            ->assertOk()
            ->assertJsonFragment(['id' => $beneficiaryId]);

        $this->actingAs($user)
            ->getJson('/api/v1/beneficiaries?with_vulnerabilities=1&search=Test'.$suffix)
            ->assertOk()
            ->assertJsonFragment(['id' => $beneficiaryId]);

        $this->actingAs($user)
            ->getJson('/api/v1/beneficiaries/households?search='.$suffix)
            ->assertOk()
            ->assertJsonFragment(['id' => $householdId]);

        $documentId = $this->actingAs($user)
            ->post("/api/v1/beneficiaries/{$beneficiaryId}/documents", [
                'document_type' => 'piece_identite',
                'file' => UploadedFile::fake()->create('identite.pdf', 120, 'application/pdf'),
            ])
            ->assertCreated()
            ->json('document.id');

        $this->actingAs($user)
            ->getJson('/api/v1/beneficiaries/documents?validation_status=pending')
            ->assertOk()
            ->assertJsonFragment(['id' => $documentId]);

        $this->actingAs($user)
            ->postJson("/api/v1/beneficiary-documents/{$documentId}/validate", [
                'validation_status' => 'validated',
            ])
            ->assertOk()
            ->assertJsonPath('document.validation_status', 'validated');
    }
}
