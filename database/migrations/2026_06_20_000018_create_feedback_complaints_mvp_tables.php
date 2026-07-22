<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('feedback_channels', function (Blueprint $table) {
            $table->id();
            $table->foreignId('location_id')->nullable()->constrained()->nullOnDelete();
            $table->string('name', 180);
            $table->string('channel_type', 80);
            $table->string('contact_value', 180)->nullable();
            $table->text('description')->nullable();
            $table->boolean('is_active')->default(true);
            $this->governance($table);
            $table->index(['location_id', 'channel_type', 'is_active'], 'feedback_channels_idx');
        });

        Schema::create('community_feedback', function (Blueprint $table) {
            $table->id();
            $table->foreignId('feedback_channel_id')->nullable()->constrained()->nullOnDelete();
            $table->foreignId('location_id')->nullable()->constrained()->nullOnDelete();
            $table->foreignId('beneficiary_id')->nullable()->constrained()->nullOnDelete();
            $table->string('case_number', 120)->unique();
            $table->string('feedback_type', 80)->default('complaint');
            $table->string('category', 120)->nullable();
            $table->string('priority', 40)->default('medium');
            $table->string('status', 40)->default('open');
            $table->string('complainant_name', 180)->nullable();
            $table->string('complainant_contact', 180)->nullable();
            $table->boolean('is_anonymous')->default(false);
            $table->boolean('is_sensitive')->default(false);
            $table->text('summary');
            $table->text('details')->nullable();
            $table->timestamp('received_at')->nullable();
            $table->timestamp('closed_at')->nullable();
            $this->governance($table);
            $table->index(['location_id', 'feedback_type', 'status'], 'feedback_lookup_idx');
        });

        Schema::create('feedback_assignments', function (Blueprint $table) {
            $table->id();
            $table->foreignId('community_feedback_id')->constrained('community_feedback')->cascadeOnDelete();
            $table->foreignId('assigned_to')->nullable()->constrained('users')->nullOnDelete();
            $table->foreignId('assigned_by')->nullable()->constrained('users')->nullOnDelete();
            $table->text('notes')->nullable();
            $table->string('status', 40)->default('assigned');
            $table->timestamp('assigned_at')->nullable();
            $table->timestamp('due_at')->nullable();
            $this->governance($table);
            $table->index(['assigned_to', 'status'], 'feedback_assign_idx');
        });

        Schema::create('feedback_resolutions', function (Blueprint $table) {
            $table->id();
            $table->foreignId('community_feedback_id')->constrained('community_feedback')->cascadeOnDelete();
            $table->foreignId('resolved_by')->nullable()->constrained('users')->nullOnDelete();
            $table->string('resolution_type', 80)->default('resolved');
            $table->text('resolution_summary');
            $table->text('corrective_actions')->nullable();
            $table->boolean('complainant_notified')->default(false);
            $table->timestamp('resolved_at')->nullable();
            $this->governance($table);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('feedback_resolutions');
        Schema::dropIfExists('feedback_assignments');
        Schema::dropIfExists('community_feedback');
        Schema::dropIfExists('feedback_channels');
    }

    private function governance(Blueprint $table): void
    {
        $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
        $table->foreignId('updated_by')->nullable()->constrained('users')->nullOnDelete();
        $table->timestamps();
        $table->softDeletes();
    }
};
