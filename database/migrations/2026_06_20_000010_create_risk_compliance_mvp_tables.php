<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('risk_registers', function (Blueprint $table) {
            $table->id();
            $table->foreignId('project_id')->nullable()->constrained()->nullOnDelete();
            $table->foreignId('location_id')->nullable()->constrained()->nullOnDelete();
            $table->string('risk_code', 100)->unique();
            $table->string('title', 220);
            $table->string('category', 120)->nullable();
            $table->text('description')->nullable();
            $table->unsignedTinyInteger('likelihood')->default(1);
            $table->unsignedTinyInteger('impact')->default(1);
            $table->unsignedTinyInteger('risk_score')->default(1);
            $table->string('owner_name', 180)->nullable();
            $table->string('status', 40)->default('open');
            $table->string('workflow_status', 40)->default('draft');
            $this->governance($table);
            $table->index(['location_id', 'category', 'status']);
        });

        Schema::create('risk_mitigations', function (Blueprint $table) {
            $table->id();
            $table->foreignId('risk_register_id')->constrained()->cascadeOnDelete();
            $table->string('action', 220);
            $table->text('description')->nullable();
            $table->string('responsible_name', 180)->nullable();
            $table->date('due_date')->nullable();
            $table->date('completed_at')->nullable();
            $table->string('status', 40)->default('planned');
            $this->governance($table);
        });

        Schema::create('compliance_controls', function (Blueprint $table) {
            $table->id();
            $table->foreignId('risk_register_id')->nullable()->constrained()->nullOnDelete();
            $table->foreignId('location_id')->nullable()->constrained()->nullOnDelete();
            $table->string('control_code', 100)->unique();
            $table->string('title', 220);
            $table->string('standard', 160)->nullable();
            $table->string('frequency', 80)->nullable();
            $table->date('last_checked_at')->nullable();
            $table->date('next_due_at')->nullable();
            $table->string('result', 40)->default('pending');
            $table->text('findings')->nullable();
            $this->governance($table);
            $table->index(['location_id', 'result', 'next_due_at']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('compliance_controls');
        Schema::dropIfExists('risk_mitigations');
        Schema::dropIfExists('risk_registers');
    }

    private function governance(Blueprint $table): void
    {
        $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
        $table->foreignId('updated_by')->nullable()->constrained('users')->nullOnDelete();
        $table->timestamps();
        $table->softDeletes();
    }
};
