<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('employees', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->nullable()->constrained()->nullOnDelete();
            $table->foreignId('location_id')->nullable()->constrained()->nullOnDelete();
            $table->string('employee_code', 80)->unique();
            $table->string('first_name', 120);
            $table->string('last_name', 120);
            $table->string('email', 191)->nullable();
            $table->string('phone', 80)->nullable();
            $table->string('job_title', 160)->nullable();
            $table->string('department', 140)->nullable();
            $table->date('hire_date')->nullable();
            $table->string('status', 40)->default('active');
            $this->governance($table);
            $table->index(['location_id', 'status']);
        });

        Schema::create('contracts', function (Blueprint $table) {
            $table->id();
            $table->foreignId('employee_id')->constrained()->cascadeOnDelete();
            $table->string('contract_type', 100);
            $table->date('start_date');
            $table->date('end_date')->nullable();
            $table->decimal('salary_amount', 16, 2)->default(0);
            $table->string('currency', 10)->default('USD');
            $table->string('status', 40)->default('active');
            $this->governance($table);
        });

        Schema::create('leaves', function (Blueprint $table) {
            $table->id();
            $table->foreignId('employee_id')->constrained()->cascadeOnDelete();
            $table->string('leave_type', 80);
            $table->date('starts_at');
            $table->date('ends_at');
            $table->text('reason')->nullable();
            $table->string('workflow_status', 40)->default('draft');
            $this->governance($table);
        });

        Schema::create('warehouses', function (Blueprint $table) {
            $table->id();
            $table->foreignId('location_id')->nullable()->constrained()->nullOnDelete();
            $table->string('code', 80)->unique();
            $table->string('name', 180);
            $table->string('manager_name', 180)->nullable();
            $table->string('status', 40)->default('active');
            $this->governance($table);
        });

        Schema::create('stock_items', function (Blueprint $table) {
            $table->id();
            $table->foreignId('warehouse_id')->constrained()->cascadeOnDelete();
            $table->string('sku', 100);
            $table->string('name', 180);
            $table->string('category', 120)->nullable();
            $table->string('unit', 40)->default('piece');
            $table->decimal('quantity_on_hand', 16, 2)->default(0);
            $table->decimal('minimum_quantity', 16, 2)->default(0);
            $table->decimal('unit_cost', 16, 2)->default(0);
            $table->string('currency', 10)->default('USD');
            $this->governance($table);
            $table->unique(['warehouse_id', 'sku']);
        });

        Schema::create('stock_movements', function (Blueprint $table) {
            $table->id();
            $table->foreignId('stock_item_id')->constrained()->cascadeOnDelete();
            $table->foreignId('project_id')->nullable()->constrained()->nullOnDelete();
            $table->string('movement_type', 40);
            $table->decimal('quantity', 16, 2);
            $table->date('movement_date');
            $table->string('reference', 120)->nullable();
            $table->text('notes')->nullable();
            $this->governance($table);
            $table->index(['stock_item_id', 'movement_type', 'movement_date']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('stock_movements');
        Schema::dropIfExists('stock_items');
        Schema::dropIfExists('warehouses');
        Schema::dropIfExists('leaves');
        Schema::dropIfExists('contracts');
        Schema::dropIfExists('employees');
    }

    private function governance(Blueprint $table): void
    {
        $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
        $table->foreignId('updated_by')->nullable()->constrained('users')->nullOnDelete();
        $table->timestamps();
        $table->softDeletes();
    }
};
