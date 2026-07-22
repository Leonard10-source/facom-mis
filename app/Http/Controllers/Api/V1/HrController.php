<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\AuditLog;
use App\Models\Contract;
use App\Models\Employee;
use App\Models\EmployeeTimesheet;
use App\Models\Leave;
use App\Models\PayrollEntry;
use App\Models\PerformanceReview;
use App\Models\Project;
use App\Support\AuthorizesMenuAccess;
use App\Support\PaginatesLists;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

class HrController extends Controller
{
    use AuthorizesMenuAccess;
    use PaginatesLists;

    public function summary(Request $request): JsonResponse
    {
        $this->authorizeMenu($request, 'hr', 'read');

        $employeeQuery = Employee::query()->visibleFor($request->user());
        $leaveQuery = Leave::query()->whereHas('employee', fn ($query) => $query->visibleFor($request->user()));
        $contractQuery = Contract::query()->whereHas('employee', fn ($query) => $query->visibleFor($request->user()));
        $timesheetQuery = EmployeeTimesheet::query()->visibleFor($request->user());
        $payrollQuery = PayrollEntry::query()->visibleFor($request->user());
        $performanceQuery = PerformanceReview::query()->visibleFor($request->user());
        $currentPeriod = now()->format('Y-m');
        $employeesTotal = (clone $employeeQuery)->count();
        $employeesActive = (clone $employeeQuery)->where('status', 'active')->count();
        $pendingLeaves = (clone $leaveQuery)->where('workflow_status', 'submitted')->count();
        $contractsActive = (clone $contractQuery)->where('status', 'active')->count();
        $pendingTimesheets = (clone $timesheetQuery)->where('status', 'submitted')->count();
        $payrollGrossCurrentPeriod = (clone $payrollQuery)->where('period', $currentPeriod)->sum('gross_pay');
        $payrollNetCurrentPeriod = (clone $payrollQuery)->where('period', $currentPeriod)->sum('net_pay');
        $performanceAverageScore = (clone $performanceQuery)->whereNotNull('score')->avg('score');
        $employees = (clone $employeeQuery)->with(['location', 'project', 'contracts'])->latest()->limit(50)->get();
        $leaves = (clone $leaveQuery)->with('employee.location')->latest()->limit(50)->get();
        $contracts = (clone $contractQuery)->with('employee.location')->latest()->limit(50)->get();
        $timesheets = (clone $timesheetQuery)->with('employee.location', 'project')->latest('timesheet_date')->limit(50)->get();
        $payrollEntries = (clone $payrollQuery)->with('employee.location')->latest()->limit(50)->get();
        $performanceReviews = (clone $performanceQuery)->with('employee.location')->latest()->limit(50)->get();
        $contractExpiringSoon = $contracts
            ->where('status', 'active')
            ->filter(fn (Contract $contract) => $contract->end_date && $contract->end_date->between(now(), now()->addDays(60)));
        $employeesWithoutContracts = $employees->filter(fn (Employee $employee) => $employee->status === 'active' && $employee->contracts->where('status', 'active')->isEmpty());
        $employeesWithoutLocation = $employees->filter(fn (Employee $employee) => blank($employee->location_id));
        $employeesWithoutEmergencyContact = $employees->filter(fn (Employee $employee) => $employee->status === 'active' && blank($employee->emergency_contact_phone));
        $reviewsDueSoon = $performanceReviews
            ->filter(fn (PerformanceReview $review) => $review->next_review_due_at && $review->next_review_due_at->between(now(), now()->addDays(30)) && $review->status !== 'approved');
        $byDepartment = (clone $employeeQuery)
            ->selectRaw("COALESCE(NULLIF(department, ''), 'Non renseigne') as department_label, count(*) as total")
            ->groupBy('department_label')
            ->orderBy('department_label')
            ->get()
            ->map(fn ($row) => ['department' => $row->department_label, 'total' => (int) $row->total]);
        $byLocation = (clone $employeeQuery)
            ->leftJoin('locations', 'locations.id', '=', 'employees.location_id')
            ->selectRaw("COALESCE(locations.name, 'Global / non affecte') as location_label, count(*) as total")
            ->groupBy('location_label')
            ->orderBy('location_label')
            ->get()
            ->map(fn ($row) => ['location' => $row->location_label, 'total' => (int) $row->total]);

        return response()->json([
            'summary' => [
                'employees_total' => $employeesTotal,
                'employees_active' => $employeesActive,
                'pending_leaves' => $pendingLeaves,
                'departments' => (clone $employeeQuery)->whereNotNull('department')->where('department', '!=', '')->distinct()->count('department'),
                'contracts_active' => $contractsActive,
                'contracts_expiring_soon' => $contractExpiringSoon->count(),
                'employees_without_contract' => $employeesWithoutContracts->count(),
                'employees_without_location' => $employeesWithoutLocation->count(),
                'employees_without_emergency_contact' => $employeesWithoutEmergencyContact->count(),
                'pending_timesheets' => $pendingTimesheets,
                'timesheet_hours_current_month' => round($timesheets->where('timesheet_date', '>=', now()->startOfMonth())->sum('hours'), 2),
                'payroll_gross_current_period' => round($payrollGrossCurrentPeriod, 2),
                'payroll_net_current_period' => round($payrollNetCurrentPeriod, 2),
                'performance_reviews_due_soon' => $reviewsDueSoon->count(),
                'performance_average_score' => $performanceAverageScore ? round($performanceAverageScore, 2) : null,
            ],
            'statistics' => [
                'by_department' => $byDepartment,
                'by_location' => $byLocation,
                'contract_expiring_soon' => $contractExpiringSoon->values(),
                'employees_without_contract' => $employeesWithoutContracts->values(),
                'employees_without_emergency_contact' => $employeesWithoutEmergencyContact->values(),
                'performance_reviews_due_soon' => $reviewsDueSoon->values(),
            ],
        ]);
    }

    public function indexEmployees(Request $request): JsonResponse
    {
        $this->authorizeMenu($request, 'hr', 'read');

        $query = Employee::query()
            ->with('location', 'project')
            ->visibleFor($request->user());

        $this->applyListFilters(
            $query,
            $request,
            ['first_name', 'last_name', 'email', 'employee_code', 'job_title', 'department', 'phone'],
            ['created_at', 'updated_at', 'status', 'first_name', 'last_name', 'employee_code', 'hire_date', 'department'],
            'created_at',
        );

        $employees = $query->paginate($this->listLimit($request));

        return response()->json([
            'employees' => $employees->items(),
            'pagination' => $this->paginationMeta($employees),
            'meta' => $this->paginationMeta($employees),
        ]);
    }

    public function storeEmployee(Request $request): JsonResponse
    {
        $this->authorizeMenu($request, 'hr', 'create');

        $data = $this->employeeData($request);
        $data['employee_code'] = blank($data['employee_code'] ?? null) ? 'EMP-'.now()->format('Ymd').'-'.Str::upper(Str::random(4)) : $data['employee_code'];
        $data['location_id'] = $request->user()->isGlobalAdmin() ? ($data['location_id'] ?? $request->user()->location_id) : $request->user()->location_id;

        $employee = Employee::query()->create($data);
        AuditLog::record($request, 'employee.create', $employee);

        return response()->json(['employee' => $employee->load('location', 'project')], 201);
    }

    public function showEmployee(Request $request, Employee $employee): JsonResponse
    {
        $this->authorizeMenu($request, 'hr', 'read');
        $this->authorizeEmployeeVisibility($request, $employee);

        AuditLog::record($request, 'employee.view', $employee);

        return response()->json([
            'employee' => $employee->load([
                'location',
                'project',
                'contracts',
                'leaves',
                'timesheets.project',
                'payrollEntries',
                'performanceReviews',
            ]),
        ]);
    }

    public function updateEmployee(Request $request, Employee $employee): JsonResponse
    {
        $this->authorizeMenu($request, 'hr', 'update');
        $this->authorizeEmployeeVisibility($request, $employee);

        $data = $this->employeeData($request, $employee);
        $data['location_id'] = $request->user()->isGlobalAdmin() ? ($data['location_id'] ?? $request->user()->location_id) : $request->user()->location_id;

        $employee->update($data);
        AuditLog::record($request, 'employee.update', $employee);

        return response()->json([
            'employee' => $employee->refresh()->load('location', 'project', 'contracts', 'leaves', 'timesheets.project', 'payrollEntries', 'performanceReviews'),
        ]);
    }

    public function destroyEmployee(Request $request, Employee $employee): JsonResponse
    {
        $this->authorizeMenu($request, 'hr', 'delete');
        $this->authorizeEmployeeVisibility($request, $employee);

        $employee->loadCount(['contracts', 'leaves', 'timesheets', 'payrollEntries', 'performanceReviews']);

        abort_if($employee->contracts()->where('status', 'active')->exists(), 422, 'Impossible de supprimer un employe avec un contrat actif. Terminez le contrat avant archivage.');

        $hasHistory = $employee->contracts_count
            + $employee->leaves_count
            + $employee->timesheets_count
            + $employee->payroll_entries_count
            + $employee->performance_reviews_count > 0;

        if ($hasHistory) {
            $employee->update(['status' => 'terminated']);
            AuditLog::record($request, 'employee.archive', $employee);

            return response()->json([
                'action' => 'archived',
                'message' => 'Employe archive afin de conserver son historique RH.',
                'employee' => $employee->refresh()->load('location', 'project'),
            ]);
        }

        AuditLog::record($request, 'employee.delete', $employee);
        $employee->delete();

        return response()->json([
            'action' => 'deleted',
            'message' => 'Employe supprime avec succes.',
        ]);
    }

    public function indexContracts(Request $request): JsonResponse
    {
        $this->authorizeMenu($request, 'hr', 'read');

        $query = Contract::query()
            ->with('employee.location')
            ->whereHas('employee', fn ($builder) => $builder->visibleFor($request->user()));

        if ($status = $request->query('status')) {
            $query->where('status', $status);
        }

        $this->applyListFilters(
            $query,
            $request,
            ['contract_type', 'currency', 'status'],
            ['created_at', 'start_date', 'end_date', 'status', 'salary_amount'],
            'created_at',
        );

        $contracts = $query->paginate($this->listLimit($request));

        return response()->json([
            'contracts' => $contracts->items(),
            'pagination' => $this->paginationMeta($contracts),
            'meta' => $this->paginationMeta($contracts),
        ]);
    }

    public function indexLeaves(Request $request): JsonResponse
    {
        $this->authorizeMenu($request, 'hr', 'read');

        $query = Leave::query()
            ->with('employee.location')
            ->whereHas('employee', fn ($builder) => $builder->visibleFor($request->user()));

        if ($status = $request->query('workflow_status') ?: $request->query('status')) {
            $query->where('workflow_status', $status);
        }

        $this->applyListFilters(
            $query,
            $request,
            ['leave_type', 'reason', 'workflow_status'],
            ['created_at', 'starts_at', 'ends_at', 'workflow_status'],
            'created_at',
        );

        $leaves = $query->paginate($this->listLimit($request));

        return response()->json([
            'leaves' => $leaves->items(),
            'pagination' => $this->paginationMeta($leaves),
            'meta' => $this->paginationMeta($leaves),
        ]);
    }

    public function indexTimesheets(Request $request): JsonResponse
    {
        $this->authorizeMenu($request, 'hr', 'read');

        $query = EmployeeTimesheet::query()
            ->with('employee.location', 'project')
            ->visibleFor($request->user());

        if ($status = $request->query('status')) {
            $query->where('status', $status);
        }

        $this->applyListFilters(
            $query,
            $request,
            ['activity_summary', 'status'],
            ['created_at', 'timesheet_date', 'hours', 'status'],
            'timesheet_date',
        );

        $timesheets = $query->paginate($this->listLimit($request));

        return response()->json([
            'timesheets' => $timesheets->items(),
            'pagination' => $this->paginationMeta($timesheets),
            'meta' => $this->paginationMeta($timesheets),
        ]);
    }

    public function indexPayroll(Request $request): JsonResponse
    {
        $this->authorizeMenu($request, 'hr', 'read');

        $query = PayrollEntry::query()
            ->with('employee.location')
            ->visibleFor($request->user());

        if ($status = $request->query('status')) {
            $query->where('status', $status);
        }

        if ($period = $request->query('period')) {
            $query->where('period', $period);
        }

        $this->applyListFilters(
            $query,
            $request,
            ['period', 'currency', 'status', 'notes'],
            ['created_at', 'period', 'gross_pay', 'net_pay', 'status'],
            'created_at',
        );

        $entries = $query->paginate($this->listLimit($request));

        return response()->json([
            'payroll_entries' => $entries->items(),
            'pagination' => $this->paginationMeta($entries),
            'meta' => $this->paginationMeta($entries),
        ]);
    }

    public function indexPerformanceReviews(Request $request): JsonResponse
    {
        $this->authorizeMenu($request, 'hr', 'read');

        $query = PerformanceReview::query()
            ->with('employee.location')
            ->visibleFor($request->user());

        if ($status = $request->query('status')) {
            $query->where('status', $status);
        }

        $this->applyListFilters(
            $query,
            $request,
            ['review_period', 'reviewer_name', 'status', 'strengths'],
            ['created_at', 'next_review_due_at', 'score', 'status'],
            'created_at',
        );

        $reviews = $query->paginate($this->listLimit($request));

        return response()->json([
            'performance_reviews' => $reviews->items(),
            'pagination' => $this->paginationMeta($reviews),
            'meta' => $this->paginationMeta($reviews),
        ]);
    }

    public function storeContract(Request $request): JsonResponse
    {
        $this->authorizeMenu($request, 'hr', 'create');

        $data = $request->validate([
            'employee_id' => ['required', 'exists:employees,id'],
            'contract_type' => ['required', 'string', 'max:100'],
            'start_date' => ['required', 'date'],
            'end_date' => ['nullable', 'date', 'after_or_equal:start_date'],
            'salary_amount' => ['nullable', 'numeric', 'min:0'],
            'currency' => ['required', Rule::in(['USD', 'CDF'])],
            'status' => ['required', Rule::in(['draft', 'active', 'expired', 'terminated'])],
        ]);

        $employee = Employee::query()->visibleFor($request->user())->findOrFail($data['employee_id']);

        if (($data['status'] ?? null) === 'active') {
            $employee->contracts()->where('status', 'active')->update(['status' => 'terminated']);
        }

        $contract = $employee->contracts()->create($data);
        AuditLog::record($request, 'contract.create', $contract);

        return response()->json(['contract' => $contract->load('employee.location')], 201);
    }

    public function updateContract(Request $request, Contract $contract): JsonResponse
    {
        $this->authorizeMenu($request, 'hr', 'update');
        $this->authorizeEmployeeVisibility($request, $contract->employee);

        $data = $request->validate([
            'contract_type' => ['sometimes', 'string', 'max:100'],
            'start_date' => ['sometimes', 'date'],
            'end_date' => ['nullable', 'date'],
            'salary_amount' => ['nullable', 'numeric', 'min:0'],
            'currency' => ['sometimes', Rule::in(['USD', 'CDF'])],
            'status' => ['sometimes', Rule::in(['draft', 'active', 'expired', 'terminated'])],
        ]);

        if (($data['status'] ?? null) === 'active') {
            $contract->employee->contracts()
                ->whereKeyNot($contract->id)
                ->where('status', 'active')
                ->update(['status' => 'terminated']);
        }

        $contract->update($data);
        AuditLog::record($request, 'contract.update', $contract);

        return response()->json(['contract' => $contract->refresh()->load('employee.location')]);
    }

    public function storeLeave(Request $request): JsonResponse
    {
        $this->authorizeMenu($request, 'hr', 'create');

        $data = $request->validate([
            'employee_id' => ['required', 'exists:employees,id'],
            'leave_type' => ['required', 'string', 'max:80'],
            'starts_at' => ['required', 'date'],
            'ends_at' => ['required', 'date', 'after_or_equal:starts_at'],
            'reason' => ['nullable', 'string'],
            'workflow_status' => ['required', Rule::in(['draft', 'submitted', 'validated', 'approved', 'rejected', 'archived'])],
        ]);

        $employee = Employee::query()->visibleFor($request->user())->findOrFail($data['employee_id']);
        $overlappingLeave = $employee->leaves()
            ->whereIn('workflow_status', ['submitted', 'validated', 'approved'])
            ->whereDate('starts_at', '<=', $data['ends_at'])
            ->whereDate('ends_at', '>=', $data['starts_at'])
            ->exists();

        abort_if($overlappingLeave, 422, 'Une demande de conge existe deja sur cette periode pour cet employe.');

        $leave = $employee->leaves()->create($data);
        AuditLog::record($request, 'leave.create', $leave);

        return response()->json(['leave' => $leave->load('employee')], 201);
    }

    public function updateLeave(Request $request, Leave $leave): JsonResponse
    {
        $this->authorizeEmployeeVisibility($request, $leave->employee);

        $data = $request->validate([
            'leave_type' => ['sometimes', 'string', 'max:80'],
            'starts_at' => ['sometimes', 'date'],
            'ends_at' => ['sometimes', 'date'],
            'reason' => ['nullable', 'string'],
            'workflow_status' => ['sometimes', Rule::in(['draft', 'submitted', 'validated', 'approved', 'rejected', 'archived'])],
        ]);

        $nextStatus = $data['workflow_status'] ?? null;
        if (in_array($nextStatus, ['approved', 'rejected', 'validated'], true)) {
            $this->authorizeMenu($request, 'hr', 'approve');
        } else {
            $this->authorizeMenu($request, 'hr', 'update');
        }

        $leave->update($data);
        AuditLog::record($request, 'leave.update', $leave);

        return response()->json(['leave' => $leave->refresh()->load('employee')]);
    }

    public function storeTimesheet(Request $request): JsonResponse
    {
        $this->authorizeMenu($request, 'hr', 'create');

        $data = $request->validate([
            'employee_id' => ['required', 'exists:employees,id'],
            'project_id' => ['nullable', 'exists:projects,id'],
            'timesheet_date' => ['required', 'date'],
            'hours' => ['required', 'numeric', 'min:0.25', 'max:24'],
            'activity_summary' => ['required', 'string', 'max:1000'],
            'status' => ['required', Rule::in(['draft', 'submitted', 'approved', 'rejected'])],
        ]);

        $employee = Employee::query()->visibleFor($request->user())->findOrFail($data['employee_id']);

        if (! blank($data['project_id'] ?? null)) {
            Project::query()->visibleFor($request->user())->findOrFail($data['project_id']);
        }

        $dailyHours = (float) $employee->timesheets()
            ->whereDate('timesheet_date', $data['timesheet_date'])
            ->sum('hours');

        abort_if($dailyHours + (float) $data['hours'] > 24, 422, 'Les heures journalieres depassent 24h pour cet employe.');

        $timesheet = $employee->timesheets()->create($data);
        AuditLog::record($request, 'employee_timesheet.create', $timesheet);

        return response()->json(['timesheet' => $timesheet->load('employee.location', 'project')], 201);
    }

    public function updateTimesheet(Request $request, EmployeeTimesheet $timesheet): JsonResponse
    {
        $this->authorizeEmployeeVisibility($request, $timesheet->employee);

        $data = $request->validate([
            'project_id' => ['nullable', 'exists:projects,id'],
            'timesheet_date' => ['sometimes', 'date'],
            'hours' => ['sometimes', 'numeric', 'min:0.25', 'max:24'],
            'activity_summary' => ['sometimes', 'string', 'max:1000'],
            'status' => ['sometimes', Rule::in(['draft', 'submitted', 'approved', 'rejected'])],
        ]);

        if (in_array($data['status'] ?? null, ['approved', 'rejected'], true)) {
            $this->authorizeMenu($request, 'hr', 'approve');
        } else {
            $this->authorizeMenu($request, 'hr', 'update');
        }

        if (! blank($data['project_id'] ?? null)) {
            Project::query()->visibleFor($request->user())->findOrFail($data['project_id']);
        }

        $timesheet->update($data);
        AuditLog::record($request, 'employee_timesheet.update', $timesheet);

        return response()->json(['timesheet' => $timesheet->refresh()->load('employee.location', 'project')]);
    }

    public function storePayrollEntry(Request $request): JsonResponse
    {
        $this->authorizeMenu($request, 'hr', 'approve');

        $data = $request->validate([
            'employee_id' => ['required', 'exists:employees,id'],
            'period' => ['required', 'regex:/^\d{4}-\d{2}$/'],
            'gross_pay' => ['required', 'numeric', 'min:0'],
            'deductions' => ['nullable', 'numeric', 'min:0'],
            'net_pay' => ['nullable', 'numeric', 'min:0'],
            'currency' => ['required', Rule::in(['USD', 'CDF'])],
            'status' => ['required', Rule::in(['draft', 'approved', 'paid', 'void'])],
            'notes' => ['nullable', 'string'],
        ]);

        $employee = Employee::query()->visibleFor($request->user())->findOrFail($data['employee_id']);
        $data['deductions'] = $data['deductions'] ?? 0;
        $data['net_pay'] = $data['net_pay'] ?? max(0, (float) $data['gross_pay'] - (float) $data['deductions']);

        abort_if((float) $data['deductions'] > (float) $data['gross_pay'], 422, 'Les retenues ne peuvent pas depasser le brut.');

        $payroll = PayrollEntry::query()->updateOrCreate(
            ['employee_id' => $employee->id, 'period' => $data['period']],
            $data
        );
        AuditLog::record($request, 'payroll_entry.upsert', $payroll);

        return response()->json(['payroll_entry' => $payroll->load('employee.location')], 201);
    }

    public function storePerformanceReview(Request $request): JsonResponse
    {
        $this->authorizeMenu($request, 'hr', 'create');

        $data = $request->validate([
            'employee_id' => ['required', 'exists:employees,id'],
            'review_period' => ['required', 'string', 'max:40'],
            'reviewer_name' => ['nullable', 'string', 'max:160'],
            'score' => ['nullable', 'numeric', 'min:0', 'max:5'],
            'strengths' => ['nullable', 'string'],
            'improvement_plan' => ['nullable', 'string'],
            'next_review_due_at' => ['nullable', 'date'],
            'status' => ['required', Rule::in(['draft', 'submitted', 'approved'])],
        ]);

        $employee = Employee::query()->visibleFor($request->user())->findOrFail($data['employee_id']);
        $review = $employee->performanceReviews()->create($data);
        AuditLog::record($request, 'performance_review.create', $review);

        return response()->json(['performance_review' => $review->load('employee.location')], 201);
    }

    public function updatePerformanceReview(Request $request, PerformanceReview $review): JsonResponse
    {
        $this->authorizeEmployeeVisibility($request, $review->employee);

        $data = $request->validate([
            'review_period' => ['sometimes', 'string', 'max:40'],
            'reviewer_name' => ['nullable', 'string', 'max:160'],
            'score' => ['nullable', 'numeric', 'min:0', 'max:5'],
            'strengths' => ['nullable', 'string'],
            'improvement_plan' => ['nullable', 'string'],
            'next_review_due_at' => ['nullable', 'date'],
            'status' => ['sometimes', Rule::in(['draft', 'submitted', 'approved'])],
        ]);

        if (($data['status'] ?? null) === 'approved') {
            $this->authorizeMenu($request, 'hr', 'approve');
        } else {
            $this->authorizeMenu($request, 'hr', 'update');
        }

        $review->update($data);
        AuditLog::record($request, 'performance_review.update', $review);

        return response()->json(['performance_review' => $review->refresh()->load('employee.location')]);
    }

    private function employeeData(Request $request, ?Employee $employee = null): array
    {
        $data = $request->validate([
            'location_id' => ['nullable', 'exists:locations,id'],
            'project_id' => ['nullable', 'exists:projects,id'],
            'employee_code' => ['nullable', 'string', 'max:80', Rule::unique('employees', 'employee_code')->ignore($employee)],
            'first_name' => ['required', 'string', 'max:120'],
            'last_name' => ['required', 'string', 'max:120'],
            'gender' => ['nullable', 'string', 'max:40'],
            'birth_date' => ['nullable', 'date', 'before:today'],
            'nationality' => ['nullable', 'string', 'max:120'],
            'email' => ['nullable', 'email', 'max:191'],
            'phone' => ['nullable', 'string', 'max:80'],
            'address' => ['nullable', 'string'],
            'emergency_contact_name' => ['nullable', 'string', 'max:160'],
            'emergency_contact_phone' => ['nullable', 'string', 'max:80'],
            'job_title' => ['nullable', 'string', 'max:160'],
            'department' => ['nullable', 'string', 'max:140'],
            'supervisor_name' => ['nullable', 'string', 'max:160'],
            'hire_date' => ['nullable', 'date'],
            'status' => ['required', Rule::in(['active', 'inactive', 'terminated'])],
        ]);

        if (! blank($data['project_id'] ?? null)) {
            Project::query()->visibleFor($request->user())->findOrFail($data['project_id']);
        }

        if ($employee && blank($data['employee_code'] ?? null)) {
            $data['employee_code'] = $employee->employee_code;
        }

        return $data;
    }

    private function authorizeEmployeeVisibility(Request $request, Employee $employee): void
    {
        abort_unless(Employee::query()->visibleFor($request->user())->whereKey($employee->id)->exists(), 403, 'Employe non autorise.');
    }
}
