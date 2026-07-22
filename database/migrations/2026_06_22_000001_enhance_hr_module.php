<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('employees', function (Blueprint $table) {
            if (! Schema::hasColumn('employees', 'project_id')) {
                $table->foreignId('project_id')->nullable()->after('location_id')->constrained()->nullOnDelete();
            }

            if (! Schema::hasColumn('employees', 'gender')) {
                $table->string('gender', 40)->nullable()->after('last_name');
            }

            if (! Schema::hasColumn('employees', 'birth_date')) {
                $table->date('birth_date')->nullable()->after('gender');
            }

            if (! Schema::hasColumn('employees', 'nationality')) {
                $table->string('nationality', 120)->nullable()->after('birth_date');
            }

            if (! Schema::hasColumn('employees', 'address')) {
                $table->text('address')->nullable()->after('phone');
            }

            if (! Schema::hasColumn('employees', 'emergency_contact_name')) {
                $table->string('emergency_contact_name', 160)->nullable()->after('address');
            }

            if (! Schema::hasColumn('employees', 'emergency_contact_phone')) {
                $table->string('emergency_contact_phone', 80)->nullable()->after('emergency_contact_name');
            }

            if (! Schema::hasColumn('employees', 'supervisor_name')) {
                $table->string('supervisor_name', 160)->nullable()->after('department');
            }
        });

        Schema::create('employee_timesheets', function (Blueprint $table) {
            $table->id();
            $table->foreignId('employee_id')->constrained()->cascadeOnDelete();
            $table->foreignId('project_id')->nullable()->constrained()->nullOnDelete();
            $table->date('timesheet_date');
            $table->decimal('hours', 5, 2);
            $table->text('activity_summary');
            $table->string('status', 40)->default('submitted');
            $this->governance($table);
            $table->index(['employee_id', 'timesheet_date'], 'emp_timesheet_employee_date_idx');
            $table->index(['project_id', 'status'], 'emp_timesheet_project_status_idx');
        });

        Schema::create('payroll_entries', function (Blueprint $table) {
            $table->id();
            $table->foreignId('employee_id')->constrained()->cascadeOnDelete();
            $table->string('period', 20);
            $table->decimal('gross_pay', 16, 2)->default(0);
            $table->decimal('deductions', 16, 2)->default(0);
            $table->decimal('net_pay', 16, 2)->default(0);
            $table->string('currency', 10)->default('USD');
            $table->string('status', 40)->default('draft');
            $table->text('notes')->nullable();
            $this->governance($table);
            $table->unique(['employee_id', 'period'], 'payroll_employee_period_unique');
            $table->index(['period', 'status'], 'payroll_period_status_idx');
        });

        Schema::create('performance_reviews', function (Blueprint $table) {
            $table->id();
            $table->foreignId('employee_id')->constrained()->cascadeOnDelete();
            $table->string('review_period', 40);
            $table->string('reviewer_name', 160)->nullable();
            $table->decimal('score', 4, 2)->nullable();
            $table->text('strengths')->nullable();
            $table->text('improvement_plan')->nullable();
            $table->date('next_review_due_at')->nullable();
            $table->string('status', 40)->default('draft');
            $this->governance($table);
            $table->index(['employee_id', 'review_period'], 'perf_employee_period_idx');
            $table->index(['next_review_due_at', 'status'], 'perf_due_status_idx');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('performance_reviews');
        Schema::dropIfExists('payroll_entries');
        Schema::dropIfExists('employee_timesheets');

        Schema::table('employees', function (Blueprint $table) {
            foreach ([
                'project_id',
                'gender',
                'birth_date',
                'nationality',
                'address',
                'emergency_contact_name',
                'emergency_contact_phone',
                'supervisor_name',
            ] as $column) {
                if (Schema::hasColumn('employees', $column)) {
                    if ($column === 'project_id') {
                        $table->dropConstrainedForeignId('project_id');
                    } else {
                        $table->dropColumn($column);
                    }
                }
            }
        });
    }

    private function governance(Blueprint $table): void
    {
        $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
        $table->foreignId('updated_by')->nullable()->constrained('users')->nullOnDelete();
        $table->timestamps();
        $table->softDeletes();
    }
};
