<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('workflow_definitions', function (Blueprint $table) {
            $table->id();
            $table->foreignId('location_id')->nullable()->constrained()->nullOnDelete();
            $table->string('module_key', 80);
            $table->string('name', 180);
            $table->text('description')->nullable();
            $table->string('trigger_event', 120);
            $table->boolean('is_active')->default(true);
            $this->governance($table);
            $table->index(['location_id', 'module_key', 'is_active'], 'wf_defs_lookup_idx');
        });

        Schema::create('workflow_steps', function (Blueprint $table) {
            $table->id();
            $table->foreignId('workflow_definition_id')->constrained()->cascadeOnDelete();
            $table->string('step_name', 180);
            $table->unsignedInteger('step_order')->default(1);
            $table->string('approver_role', 80)->nullable();
            $table->foreignId('approver_user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->boolean('is_required')->default(true);
            $table->unsignedInteger('sla_hours')->default(48);
            $this->governance($table);
            $table->index(['workflow_definition_id', 'step_order'], 'wf_steps_order_idx');
        });

        Schema::create('approval_requests', function (Blueprint $table) {
            $table->id();
            $table->foreignId('workflow_definition_id')->nullable()->constrained()->nullOnDelete();
            $table->foreignId('current_step_id')->nullable()->constrained('workflow_steps')->nullOnDelete();
            $table->foreignId('requested_by')->nullable()->constrained('users')->nullOnDelete();
            $table->foreignId('location_id')->nullable()->constrained()->nullOnDelete();
            $table->string('module_key', 80);
            $table->string('record_type', 120);
            $table->unsignedBigInteger('record_id')->nullable();
            $table->string('title', 220);
            $table->text('justification')->nullable();
            $table->string('status', 40)->default('pending');
            $table->timestamp('submitted_at')->nullable();
            $table->timestamp('completed_at')->nullable();
            $this->governance($table);
            $table->index(['location_id', 'module_key', 'status'], 'approval_req_lookup_idx');
        });

        Schema::create('approval_decisions', function (Blueprint $table) {
            $table->id();
            $table->foreignId('approval_request_id')->constrained()->cascadeOnDelete();
            $table->foreignId('workflow_step_id')->nullable()->constrained()->nullOnDelete();
            $table->foreignId('decided_by')->nullable()->constrained('users')->nullOnDelete();
            $table->string('decision', 40);
            $table->text('comments')->nullable();
            $table->timestamp('decided_at')->nullable();
            $this->governance($table);
            $table->index(['approval_request_id', 'decision'], 'approval_decision_idx');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('approval_decisions');
        Schema::dropIfExists('approval_requests');
        Schema::dropIfExists('workflow_steps');
        Schema::dropIfExists('workflow_definitions');
    }

    private function governance(Blueprint $table): void
    {
        $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
        $table->foreignId('updated_by')->nullable()->constrained('users')->nullOnDelete();
        $table->timestamps();
        $table->softDeletes();
    }
};
