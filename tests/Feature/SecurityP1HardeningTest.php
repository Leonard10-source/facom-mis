<?php

namespace Tests\Feature;

use App\Models\ManagedDocument;
use App\Models\Menu;
use App\Models\MobileDevice;
use App\Models\Permission;
use App\Models\Project;
use App\Models\User;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class SecurityP1HardeningTest extends TestCase
{
    public function test_beneficiary_rejects_forged_approved_workflow_status(): void
    {
        $user = User::query()->where('email', 'superadmin@facom.org')->firstOrFail();

        $this->actingAs($user)
            ->postJson('/api/v1/beneficiaries', [
                'location_id' => $user->location_id,
                'category' => 'individual',
                'first_name' => 'Forge',
                'last_name' => 'Workflow',
                'consent_status' => 'granted',
                'workflow_status' => 'approved',
            ])
            ->assertUnprocessable();
    }

    public function test_expense_cannot_be_created_as_approved(): void
    {
        $user = User::query()->where('email', 'superadmin@facom.org')->firstOrFail();
        $project = Project::query()->create([
            'code' => 'PRJ-SEC-'.uniqid(),
            'title' => 'Projet securite',
            'location_id' => $user->location_id,
            'currency' => 'USD',
            'status' => 'active',
            'workflow_status' => 'draft',
            'progress' => 10,
        ]);

        $expense = $this->actingAs($user)
            ->postJson('/api/v1/finance/expenses', [
                'project_id' => $project->id,
                'expense_date' => now()->toDateString(),
                'description' => 'Depense protegee',
                'amount' => 100,
                'currency' => 'USD',
                'status' => 'posted',
                'workflow_status' => 'approved',
            ])
            ->assertCreated()
            ->json('expense');

        $this->assertSame('draft', $expense['status']);
        $this->assertSame('draft', $expense['workflow_status']);
    }

    public function test_confidential_document_download_requires_approve_ability(): void
    {
        Storage::fake('local');
        $admin = User::query()->where('email', 'superadmin@facom.org')->firstOrFail();
        $agent = User::query()->create([
            'name' => 'Agent Docs',
            'email' => 'agent.docs.'.uniqid().'@facom.org',
            'password' => Hash::make('FacomLocal@2026!'),
            'role' => 'Agent',
            'location_id' => $admin->location_id,
            'is_active' => true,
        ]);

        $documentsMenu = Menu::query()->where('key', 'documents')->firstOrFail();
        Permission::query()->updateOrCreate(
            ['role' => 'Agent', 'menu_id' => $documentsMenu->id, 'user_id' => null],
            [
                'can_create' => true,
                'can_read' => true,
                'can_update' => true,
                'can_delete' => false,
                'can_approve' => false,
                'can_export' => false,
            ],
        );

        $path = 'managed-documents/sec-'.uniqid().'.txt';
        Storage::disk('local')->put($path, 'secret');

        $document = ManagedDocument::query()->create([
            'location_id' => $admin->location_id,
            'reference' => 'DOC-SEC-'.uniqid(),
            'title' => 'Confidentiel',
            'document_type' => 'policy',
            'file_path' => $path,
            'original_name' => 'secret.txt',
            'mime_type' => 'text/plain',
            'file_size' => 6,
            'confidentiality' => 'confidential',
            'validation_status' => 'validated',
        ]);

        $this->actingAs($agent)
            ->get("/api/v1/documents/{$document->id}/download")
            ->assertForbidden();

        $this->actingAs($admin)
            ->get("/api/v1/documents/{$document->id}/download")
            ->assertOk();

        $document->delete();
        $agent->delete();
    }

    public function test_device_uuid_cannot_be_taken_over(): void
    {
        $admin = User::query()->where('email', 'superadmin@facom.org')->firstOrFail();
        $owner = User::query()->create([
            'name' => 'Device Owner',
            'email' => 'device.owner.'.uniqid().'@facom.org',
            'password' => Hash::make('FacomLocal@2026!'),
            'role' => 'Agent',
            'location_id' => $admin->location_id,
            'is_active' => true,
        ]);
        $attacker = User::query()->create([
            'name' => 'Device Attacker',
            'email' => 'device.attacker.'.uniqid().'@facom.org',
            'password' => Hash::make('FacomLocal@2026!'),
            'role' => 'Agent',
            'location_id' => $admin->location_id,
            'is_active' => true,
        ]);

        $uuid = 'owned-device-'.uniqid();
        MobileDevice::query()->create([
            'user_id' => $owner->id,
            'location_id' => $owner->location_id,
            'device_uuid' => $uuid,
            'device_name' => 'Owner phone',
            'status' => 'active',
        ]);

        $this->actingAs($attacker)
            ->postJson('/api/v1/mobile/devices', [
                'device_uuid' => $uuid,
                'device_name' => 'Hijacked',
            ])
            ->assertForbidden();

        $owner->delete();
        $attacker->delete();
    }

    public function test_project_fk_is_scoped_for_beneficiaries(): void
    {
        $siteA = \App\Models\Location::query()->create([
            'code' => 'SEC-FK-A-'.uniqid(),
            'name' => 'Site A',
            'country' => 'RDC',
            'city' => 'Goma',
        ]);
        $siteB = \App\Models\Location::query()->create([
            'code' => 'SEC-FK-B-'.uniqid(),
            'name' => 'Site B',
            'country' => 'RDC',
            'city' => 'Bukavu',
        ]);
        $manager = User::query()->create([
            'name' => 'Manager FK',
            'email' => 'manager.fk.'.uniqid().'@facom.org',
            'password' => Hash::make('FacomLocal@2026!'),
            'role' => 'Manager',
            'location_id' => $siteA->id,
            'is_active' => true,
        ]);
        $foreignProject = Project::query()->create([
            'code' => 'PRJ-FK-'.uniqid(),
            'title' => 'Projet distant',
            'location_id' => $siteB->id,
            'currency' => 'USD',
            'status' => 'active',
            'workflow_status' => 'draft',
            'progress' => 5,
        ]);

        $this->actingAs($manager)
            ->postJson('/api/v1/beneficiaries', [
                'location_id' => $siteA->id,
                'project_id' => $foreignProject->id,
                'category' => 'individual',
                'first_name' => 'Cross',
                'last_name' => 'Location',
                'consent_status' => 'pending',
                'workflow_status' => 'draft',
            ])
            ->assertNotFound();

        $manager->delete();
    }
}
