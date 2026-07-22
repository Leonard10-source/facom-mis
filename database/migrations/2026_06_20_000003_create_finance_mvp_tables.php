<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('budgets', function (Blueprint $table) {
            $table->id();
            $table->foreignId('project_id')->constrained()->cascadeOnDelete();
            $table->foreignId('location_id')->nullable()->constrained()->nullOnDelete();
            $table->string('code', 80)->unique();
            $table->string('title', 220);
            $table->string('currency', 10)->default('USD');
            $table->decimal('planned_amount', 16, 2)->default(0);
            $table->decimal('revised_amount', 16, 2)->default(0);
            $table->string('status', 40)->default('draft');
            $table->string('workflow_status', 40)->default('draft');
            $this->governance($table);
            $table->index(['project_id', 'location_id', 'status']);
        });

        Schema::create('budget_lines', function (Blueprint $table) {
            $table->id();
            $table->foreignId('budget_id')->constrained()->cascadeOnDelete();
            $table->string('code', 80);
            $table->string('label', 220);
            $table->string('category', 120)->nullable();
            $table->decimal('planned_amount', 16, 2)->default(0);
            $table->decimal('revised_amount', 16, 2)->default(0);
            $table->timestamps();
            $table->unique(['budget_id', 'code']);
        });

        Schema::create('expenses', function (Blueprint $table) {
            $table->id();
            $table->foreignId('project_id')->constrained()->cascadeOnDelete();
            $table->foreignId('budget_id')->nullable()->constrained()->nullOnDelete();
            $table->foreignId('budget_line_id')->nullable()->constrained()->nullOnDelete();
            $table->foreignId('location_id')->nullable()->constrained()->nullOnDelete();
            $table->date('expense_date');
            $table->string('reference', 100)->unique();
            $table->string('description', 255);
            $table->decimal('amount', 16, 2);
            $table->string('currency', 10)->default('USD');
            $table->decimal('exchange_rate', 16, 6)->default(1);
            $table->decimal('amount_usd', 16, 2)->default(0);
            $table->string('vendor', 180)->nullable();
            $table->string('receipt_path')->nullable();
            $table->string('status', 40)->default('draft');
            $table->string('workflow_status', 40)->default('draft');
            $this->governance($table);
            $table->index(['project_id', 'location_id', 'expense_date']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('expenses');
        Schema::dropIfExists('budget_lines');
        Schema::dropIfExists('budgets');
    }

    private function governance(Blueprint $table): void
    {
        $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
        $table->foreignId('updated_by')->nullable()->constrained('users')->nullOnDelete();
        $table->timestamps();
        $table->softDeletes();
    }
};
