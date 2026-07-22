<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('assets', function (Blueprint $table) {
            $table->id();
            $table->foreignId('location_id')->nullable()->constrained()->nullOnDelete();
            $table->foreignId('project_id')->nullable()->constrained()->nullOnDelete();
            $table->string('asset_code', 100)->unique();
            $table->string('name', 180);
            $table->string('category', 120)->nullable();
            $table->string('serial_number', 140)->nullable();
            $table->date('purchase_date')->nullable();
            $table->decimal('purchase_value', 16, 2)->default(0);
            $table->decimal('current_value', 16, 2)->default(0);
            $table->string('currency', 10)->default('USD');
            $table->string('condition', 60)->default('good');
            $table->string('status', 40)->default('available');
            $this->governance($table);
            $table->index(['location_id', 'category', 'status']);
        });

        Schema::create('asset_assignments', function (Blueprint $table) {
            $table->id();
            $table->foreignId('asset_id')->constrained()->cascadeOnDelete();
            $table->foreignId('employee_id')->nullable()->constrained()->nullOnDelete();
            $table->foreignId('project_id')->nullable()->constrained()->nullOnDelete();
            $table->date('assigned_at');
            $table->date('returned_at')->nullable();
            $table->string('assigned_to_name', 180)->nullable();
            $table->text('notes')->nullable();
            $table->string('status', 40)->default('active');
            $this->governance($table);
        });

        Schema::create('asset_maintenances', function (Blueprint $table) {
            $table->id();
            $table->foreignId('asset_id')->constrained()->cascadeOnDelete();
            $table->date('maintenance_date');
            $table->string('maintenance_type', 100);
            $table->string('provider', 180)->nullable();
            $table->decimal('cost_amount', 16, 2)->default(0);
            $table->string('currency', 10)->default('USD');
            $table->text('description')->nullable();
            $table->date('next_due_date')->nullable();
            $table->string('status', 40)->default('completed');
            $this->governance($table);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('asset_maintenances');
        Schema::dropIfExists('asset_assignments');
        Schema::dropIfExists('assets');
    }

    private function governance(Blueprint $table): void
    {
        $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
        $table->foreignId('updated_by')->nullable()->constrained('users')->nullOnDelete();
        $table->timestamps();
        $table->softDeletes();
    }
};
