<?php

namespace Tests\Feature;

use App\Models\User;
use Tests\TestCase;

class MvpDashboardTest extends TestCase
{
    public function test_super_admin_can_view_mvp_dashboard(): void
    {
        $user = User::query()->where('email', 'superadmin@facom.org')->firstOrFail();

        $this->actingAs($user)
            ->getJson('/api/v1/dashboard')
            ->assertOk()
            ->assertJsonStructure([
                'kpis' => [
                    'beneficiaries',
                    'households',
                    'active_projects',
                    'activities_late',
                    'average_project_progress',
                    'indicator_achievement_rate',
                    'critical_alerts',
                ],
                'metrics' => [
                    'beneficiaries',
                    'beneficiaries_count',
                    'active_projects',
                    'budget_total',
                    'alerts_count',
                ],
                'beneficiaries_by_category',
                'projects_by_status',
                'recent_interventions',
            ]);
    }

    public function test_super_admin_can_export_professional_module_documents(): void
    {
        $user = User::query()->where('email', 'superadmin@facom.org')->firstOrFail();
        $suffix = uniqid();

        $this->actingAs($user)->postJson('/api/v1/hr/employees', [
            'first_name' => 'ExportIncluded'.$suffix,
            'last_name' => 'Agent',
            'email' => 'export.included.'.$suffix.'@example.org',
            'phone' => '+243810001111',
            'job_title' => 'Responsable export',
            'department' => 'Operations',
            'supervisor_name' => 'Direction FACOM',
            'emergency_contact_name' => 'Contact FACOM',
            'emergency_contact_phone' => '+243820001111',
            'status' => 'active',
        ])->assertCreated();

        $this->actingAs($user)->postJson('/api/v1/hr/employees', [
            'first_name' => 'ExportExcluded',
            'last_name' => 'Agent',
            'email' => 'export.excluded.'.$suffix.'@example.org',
            'job_title' => 'Assistant export',
            'department' => 'Operations',
            'status' => 'active',
        ])->assertCreated();

        $excel = $this->actingAs($user)->get('/api/v1/exports/hr/excel?search=ExportIncluded'.$suffix);

        $excel->assertOk();
        $excelContent = $excel->getContent();
        $this->assertStringNotContainsString('FACOM MIS - Export officiel', $excelContent);
        $this->assertStringNotContainsString('Document genere selon les droits, filtres et tris appliques dans l interface', $excelContent);
        $this->assertStringContainsString('Informations du document', $excelContent);
        $this->assertStringContainsString('Donnees exportees', $excelContent);
        $this->assertStringContainsString('ExportIncluded'.$suffix.' Agent', $excelContent);
        $this->assertStringContainsString('Responsable export', $excelContent);
        $this->assertStringContainsString('Direction FACOM', $excelContent);
        $this->assertStringContainsString('Document officiel FACOM MIS', $excelContent);
        $this->assertStringContainsString('Fondation Actions Communes', $excelContent);
        $this->assertStringContainsString('+243815244969', $excelContent);
        $this->assertStringContainsString('acomfdt@gmail.com', $excelContent);
        $this->assertStringContainsString('Localisation :', $excelContent);
        $this->assertStringContainsString('data:image/jpeg;base64,', $excelContent);
        $this->assertStringNotContainsString('ExportExcluded Agent', $excelContent);

        $pdf = $this->actingAs($user)->get('/api/v1/exports/hr/pdf?search=ExportIncluded'.$suffix);

        $pdf->assertOk();
        $pdfContent = $pdf->getContent();
        $this->assertStringStartsWith('%PDF-1.4', $pdfContent);
        $this->assertStringNotContainsString('Document genere selon les droits, filtres et tris appliques dans l interface', $pdfContent);
        $this->assertStringContainsString('Informations du document', $pdfContent);
        $this->assertStringContainsString('ExportIncluded'.$suffix.' Agent', $pdfContent);
        $this->assertStringContainsString('Fonction', $pdfContent);
        $this->assertStringContainsString('Responsable export', $pdfContent);
        $this->assertStringContainsString('Document officiel FACOM MIS', $pdfContent);
        $this->assertStringContainsString('+243815244969', $pdfContent);
        $this->assertStringContainsString('acomfdt@gmail.com', $pdfContent);
        $this->assertStringContainsString('/Subtype /Image', $pdfContent);
        $this->assertStringNotContainsString('FACOM MIS - Export officiel', $pdfContent);
    }

    public function test_professional_export_design_applies_to_all_exportable_modules(): void
    {
        $user = User::query()->where('email', 'superadmin@facom.org')->firstOrFail();
        $modules = [
            'beneficiaries',
            'projects',
            'meal',
            'finance',
            'documents',
            'training',
            'assets',
            'risks',
            'procurement',
            'executive',
            'portal',
            'mobile',
            'notifications',
            'workflow',
            'communication',
            'feedback',
            'hr',
            'logistics',
            'partnerships',
            'gis',
            'audit',
        ];

        foreach ($modules as $module) {
            $excelContent = $this->actingAs($user)
                ->get("/api/v1/exports/{$module}/excel")
                ->assertOk()
                ->getContent();

            $this->assertStringContainsString('Informations du document', $excelContent, "Excel export missing metadata for {$module}.");
            $this->assertStringContainsString('Donnees exportees', $excelContent, "Excel export missing data section for {$module}.");
            $this->assertStringContainsString('Document officiel FACOM MIS', $excelContent, "Excel export missing footer for {$module}.");
            $this->assertStringContainsString('+243815244969', $excelContent, "Excel export missing phone for {$module}.");
            $this->assertStringContainsString('Fondation Actions Communes', $excelContent, "Excel export missing organisation for {$module}.");

            $pdfContent = $this->actingAs($user)
                ->get("/api/v1/exports/{$module}/pdf")
                ->assertOk()
                ->getContent();

            $this->assertStringStartsWith('%PDF-1.4', $pdfContent, "PDF export is invalid for {$module}.");
            $this->assertStringContainsString('Informations du document', $pdfContent, "PDF export missing metadata for {$module}.");
            $this->assertStringContainsString('Document officiel FACOM MIS', $pdfContent, "PDF export missing footer for {$module}.");
            $this->assertStringContainsString('+243815244969', $pdfContent, "PDF export missing phone for {$module}.");
            $this->assertStringContainsString('/Subtype /Image', $pdfContent, "PDF export missing logo image for {$module}.");
        }
    }
}
