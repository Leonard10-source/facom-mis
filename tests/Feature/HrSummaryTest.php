<?php

namespace Tests\Feature;

use App\Models\Employee;
use App\Models\User;
use Tests\TestCase;

class HrSummaryTest extends TestCase
{
    public function test_super_admin_can_view_hr_summary(): void
    {
        $user = User::query()->where('email', 'superadmin@facom.org')->firstOrFail();

        $this->actingAs($user)
            ->getJson('/api/v1/hr/summary')
            ->assertOk()
            ->assertJsonStructure([
                'summary' => [
                    'employees_total',
                    'employees_active',
                    'pending_leaves',
                    'departments',
                ],
                'statistics' => [
                    'by_department',
                    'by_location',
                ],
            ]);
    }

    public function test_super_admin_can_create_employee_without_manual_code(): void
    {
        $user = User::query()->where('email', 'superadmin@facom.org')->firstOrFail();

        $response = $this->actingAs($user)
            ->postJson('/api/v1/hr/employees', [
                'first_name' => 'Aline',
                'last_name' => 'Kabona',
                'email' => 'aline.kabona@example.org',
                'phone' => '+243810000000',
                'job_title' => 'Officier RH',
                'department' => 'Ressources humaines',
                'hire_date' => now()->toDateString(),
                'status' => 'active',
            ]);

        $response
            ->assertCreated()
            ->assertJsonPath('employee.first_name', 'Aline');

        $this->assertDatabaseHas('employees', [
            'email' => 'aline.kabona@example.org',
        ]);

        $this->assertNotEmpty(Employee::query()->where('email', 'aline.kabona@example.org')->value('employee_code'));
    }

    public function test_super_admin_can_record_hr_operations(): void
    {
        $user = User::query()->where('email', 'superadmin@facom.org')->firstOrFail();

        $employeeId = $this->actingAs($user)
            ->postJson('/api/v1/hr/employees', [
                'first_name' => 'Jean',
                'last_name' => 'Mukendi',
                'email' => 'jean.mukendi@example.org',
                'job_title' => 'Charge de programme',
                'department' => 'Programmes',
                'emergency_contact_name' => 'Marie Mukendi',
                'emergency_contact_phone' => '+243820000000',
                'status' => 'active',
            ])
            ->assertCreated()
            ->json('employee.id');

        $this->actingAs($user)
            ->postJson('/api/v1/hr/timesheets', [
                'employee_id' => $employeeId,
                'timesheet_date' => now()->toDateString(),
                'hours' => 7.5,
                'activity_summary' => 'Suivi des activites terrain et coordination equipe.',
                'status' => 'submitted',
            ])
            ->assertCreated()
            ->assertJsonPath('timesheet.hours', '7.50');

        $this->actingAs($user)
            ->postJson('/api/v1/hr/payroll', [
                'employee_id' => $employeeId,
                'period' => now()->format('Y-m'),
                'gross_pay' => 1200,
                'deductions' => 150,
                'currency' => 'USD',
                'status' => 'approved',
            ])
            ->assertCreated()
            ->assertJsonPath('payroll_entry.net_pay', '1050.00');

        $this->actingAs($user)
            ->postJson('/api/v1/hr/performance-reviews', [
                'employee_id' => $employeeId,
                'review_period' => now()->format('Y').'-S1',
                'reviewer_name' => 'Responsable RH',
                'score' => 4.2,
                'strengths' => 'Bonne coordination terrain.',
                'improvement_plan' => 'Renforcer la documentation des activites.',
                'next_review_due_at' => now()->addMonth()->toDateString(),
                'status' => 'submitted',
            ])
            ->assertCreated()
            ->assertJsonPath('performance_review.score', '4.20');

        $this->actingAs($user)
            ->getJson('/api/v1/hr/summary')
            ->assertOk()
            ->assertJsonStructure([
                'summary' => [
                    'pending_timesheets',
                    'payroll_net_current_period',
                    'performance_average_score',
                ],
                'statistics',
            ]);
    }

    public function test_super_admin_can_view_update_and_delete_employee_record(): void
    {
        $user = User::query()->where('email', 'superadmin@facom.org')->firstOrFail();

        $employeeId = $this->actingAs($user)
            ->postJson('/api/v1/hr/employees', [
                'first_name' => 'Patrick',
                'last_name' => 'Banza',
                'email' => 'patrick.banza@example.org',
                'job_title' => 'Assistant administratif',
                'department' => 'Administration',
                'status' => 'active',
            ])
            ->assertCreated()
            ->json('employee.id');

        $this->actingAs($user)
            ->getJson("/api/v1/hr/employees/{$employeeId}")
            ->assertOk()
            ->assertJsonPath('employee.email', 'patrick.banza@example.org')
            ->assertJsonStructure([
                'employee' => [
                    'contracts',
                    'leaves',
                    'timesheets',
                    'payroll_entries',
                    'performance_reviews',
                ],
            ]);

        $this->actingAs($user)
            ->putJson("/api/v1/hr/employees/{$employeeId}", [
                'employee_code' => Employee::query()->findOrFail($employeeId)->employee_code,
                'first_name' => 'Patrick',
                'last_name' => 'Banza',
                'email' => 'patrick.banza@example.org',
                'phone' => '+243820000000',
                'gender' => 'M',
                'nationality' => 'Congolaise',
                'address' => 'Goma',
                'job_title' => 'Responsable administratif',
                'department' => 'Administration',
                'supervisor_name' => 'Chef RH',
                'hire_date' => now()->subYear()->toDateString(),
                'emergency_contact_name' => 'Contact Famille',
                'emergency_contact_phone' => '+243830000000',
                'status' => 'active',
            ])
            ->assertOk()
            ->assertJsonPath('employee.job_title', 'Responsable administratif')
            ->assertJsonPath('employee.supervisor_name', 'Chef RH')
            ->assertJsonPath('employee.phone', '+243820000000');

        $this->actingAs($user)
            ->deleteJson("/api/v1/hr/employees/{$employeeId}")
            ->assertOk()
            ->assertJsonPath('action', 'deleted');

        $this->assertSoftDeleted('employees', ['id' => $employeeId]);
    }

    public function test_employee_with_history_is_archived_instead_of_deleted(): void
    {
        $user = User::query()->where('email', 'superadmin@facom.org')->firstOrFail();

        $employeeId = $this->actingAs($user)
            ->postJson('/api/v1/hr/employees', [
                'first_name' => 'Sarah',
                'last_name' => 'Kalume',
                'email' => 'sarah.kalume@example.org',
                'job_title' => 'Officier terrain',
                'department' => 'Operations',
                'status' => 'active',
            ])
            ->assertCreated()
            ->json('employee.id');

        $this->actingAs($user)
            ->postJson('/api/v1/hr/timesheets', [
                'employee_id' => $employeeId,
                'timesheet_date' => now()->toDateString(),
                'hours' => 6,
                'activity_summary' => 'Appui operationnel aux equipes terrain.',
                'status' => 'approved',
            ])
            ->assertCreated();

        $this->actingAs($user)
            ->deleteJson("/api/v1/hr/employees/{$employeeId}")
            ->assertOk()
            ->assertJsonPath('action', 'archived')
            ->assertJsonPath('employee.status', 'terminated');

        $this->assertDatabaseHas('employees', [
            'id' => $employeeId,
            'status' => 'terminated',
            'deleted_at' => null,
        ]);
    }

    public function test_super_admin_can_list_hr_operation_registries(): void
    {
        $user = User::query()->where('email', 'superadmin@facom.org')->firstOrFail();

        $this->actingAs($user)->getJson('/api/v1/hr/contracts')->assertOk()->assertJsonStructure(['contracts', 'pagination']);
        $this->actingAs($user)->getJson('/api/v1/hr/leaves')->assertOk()->assertJsonStructure(['leaves', 'pagination']);
        $this->actingAs($user)->getJson('/api/v1/hr/timesheets')->assertOk()->assertJsonStructure(['timesheets', 'pagination']);
        $this->actingAs($user)->getJson('/api/v1/hr/payroll')->assertOk()->assertJsonStructure(['payroll_entries', 'pagination']);
        $this->actingAs($user)->getJson('/api/v1/hr/performance-reviews')->assertOk()->assertJsonStructure(['performance_reviews', 'pagination']);
    }

    public function test_super_admin_can_manage_contracts_leaves_and_timesheet_approvals(): void
    {
        $user = User::query()->where('email', 'superadmin@facom.org')->firstOrFail();
        $suffix = now()->format('His');

        $employeeId = $this->actingAs($user)
            ->postJson('/api/v1/hr/employees', [
                'first_name' => 'Grace',
                'last_name' => 'Workflow'.$suffix,
                'email' => 'grace.workflow'.$suffix.'@example.org',
                'job_title' => 'Coordinatrice',
                'department' => 'Programmes',
                'status' => 'active',
            ])
            ->assertCreated()
            ->json('employee.id');

        $contractId = $this->actingAs($user)
            ->postJson('/api/v1/hr/contracts', [
                'employee_id' => $employeeId,
                'contract_type' => 'CDD',
                'start_date' => now()->toDateString(),
                'end_date' => now()->addMonths(6)->toDateString(),
                'salary_amount' => 900,
                'currency' => 'USD',
                'status' => 'active',
            ])
            ->assertCreated()
            ->json('contract.id');

        $this->actingAs($user)
            ->putJson("/api/v1/hr/contracts/{$contractId}", ['status' => 'terminated'])
            ->assertOk()
            ->assertJsonPath('contract.status', 'terminated');

        $leaveId = $this->actingAs($user)
            ->postJson('/api/v1/hr/leaves', [
                'employee_id' => $employeeId,
                'leave_type' => 'Annuel',
                'starts_at' => now()->addDays(10)->toDateString(),
                'ends_at' => now()->addDays(14)->toDateString(),
                'reason' => 'Repos familiale',
                'workflow_status' => 'submitted',
            ])
            ->assertCreated()
            ->json('leave.id');

        $this->actingAs($user)
            ->putJson("/api/v1/hr/leaves/{$leaveId}", ['workflow_status' => 'approved'])
            ->assertOk()
            ->assertJsonPath('leave.workflow_status', 'approved');

        $timesheetId = $this->actingAs($user)
            ->postJson('/api/v1/hr/timesheets', [
                'employee_id' => $employeeId,
                'timesheet_date' => now()->toDateString(),
                'hours' => 8,
                'activity_summary' => 'Coordination terrain et reporting.',
                'status' => 'submitted',
            ])
            ->assertCreated()
            ->json('timesheet.id');

        $this->actingAs($user)
            ->putJson("/api/v1/hr/timesheets/{$timesheetId}", ['status' => 'approved'])
            ->assertOk()
            ->assertJsonPath('timesheet.status', 'approved');

        $reviewId = $this->actingAs($user)
            ->postJson('/api/v1/hr/performance-reviews', [
                'employee_id' => $employeeId,
                'review_period' => now()->format('Y').'-S2',
                'reviewer_name' => 'RH',
                'score' => 4,
                'status' => 'submitted',
            ])
            ->assertCreated()
            ->json('performance_review.id');

        $this->actingAs($user)
            ->putJson("/api/v1/hr/performance-reviews/{$reviewId}", ['status' => 'approved'])
            ->assertOk()
            ->assertJsonPath('performance_review.status', 'approved');
    }
}
