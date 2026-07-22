<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('suppliers', function (Blueprint $table) {
            $table->id();
            $table->foreignId('location_id')->nullable()->constrained()->nullOnDelete();
            $table->string('supplier_code', 100)->unique();
            $table->string('name', 180);
            $table->string('category', 120)->nullable();
            $table->string('contact_name', 180)->nullable();
            $table->string('email', 191)->nullable();
            $table->string('phone', 80)->nullable();
            $table->string('tax_number', 120)->nullable();
            $table->string('status', 40)->default('active');
            $this->governance($table);
        });

        Schema::create('purchase_requests', function (Blueprint $table) {
            $table->id();
            $table->foreignId('project_id')->nullable()->constrained()->nullOnDelete();
            $table->foreignId('location_id')->nullable()->constrained()->nullOnDelete();
            $table->string('request_number', 100)->unique();
            $table->string('title', 220);
            $table->text('justification')->nullable();
            $table->decimal('estimated_amount', 16, 2)->default(0);
            $table->string('currency', 10)->default('USD');
            $table->date('needed_by')->nullable();
            $table->string('status', 40)->default('draft');
            $table->string('workflow_status', 40)->default('draft');
            $this->governance($table);
            $table->index(['location_id', 'status', 'workflow_status']);
        });

        Schema::create('purchase_request_lines', function (Blueprint $table) {
            $table->id();
            $table->foreignId('purchase_request_id')->constrained()->cascadeOnDelete();
            $table->string('item_description', 220);
            $table->decimal('quantity', 16, 2)->default(1);
            $table->string('unit', 40)->default('piece');
            $table->decimal('estimated_unit_cost', 16, 2)->default(0);
            $table->string('budget_line', 120)->nullable();
            $this->governance($table);
        });

        Schema::create('purchase_orders', function (Blueprint $table) {
            $table->id();
            $table->foreignId('purchase_request_id')->nullable()->constrained()->nullOnDelete();
            $table->foreignId('supplier_id')->nullable()->constrained()->nullOnDelete();
            $table->string('order_number', 100)->unique();
            $table->date('order_date')->nullable();
            $table->decimal('total_amount', 16, 2)->default(0);
            $table->string('currency', 10)->default('USD');
            $table->string('delivery_status', 40)->default('pending');
            $table->string('workflow_status', 40)->default('draft');
            $table->text('notes')->nullable();
            $this->governance($table);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('purchase_orders');
        Schema::dropIfExists('purchase_request_lines');
        Schema::dropIfExists('purchase_requests');
        Schema::dropIfExists('suppliers');
    }

    private function governance(Blueprint $table): void
    {
        $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
        $table->foreignId('updated_by')->nullable()->constrained('users')->nullOnDelete();
        $table->timestamps();
        $table->softDeletes();
    }
};
