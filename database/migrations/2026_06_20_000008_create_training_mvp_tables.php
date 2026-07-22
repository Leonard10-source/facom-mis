<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('training_sessions', function (Blueprint $table) {
            $table->id();
            $table->foreignId('project_id')->nullable()->constrained()->nullOnDelete();
            $table->foreignId('location_id')->nullable()->constrained()->nullOnDelete();
            $table->string('code', 80)->unique();
            $table->string('title', 220);
            $table->string('topic', 160)->nullable();
            $table->string('facilitator', 180)->nullable();
            $table->date('starts_at')->nullable();
            $table->date('ends_at')->nullable();
            $table->string('venue', 180)->nullable();
            $table->unsignedInteger('target_participants')->default(0);
            $table->string('status', 40)->default('planned');
            $table->string('workflow_status', 40)->default('draft');
            $this->governance($table);
            $table->index(['location_id', 'status', 'workflow_status']);
        });

        Schema::create('training_participants', function (Blueprint $table) {
            $table->id();
            $table->foreignId('training_session_id')->constrained()->cascadeOnDelete();
            $table->foreignId('beneficiary_id')->nullable()->constrained()->nullOnDelete();
            $table->foreignId('employee_id')->nullable()->constrained()->nullOnDelete();
            $table->string('participant_type', 60)->default('external');
            $table->string('full_name', 180);
            $table->string('gender', 30)->nullable();
            $table->string('phone', 80)->nullable();
            $table->string('organization', 180)->nullable();
            $table->string('role', 120)->nullable();
            $table->string('status', 40)->default('registered');
            $this->governance($table);
        });

        Schema::create('training_attendances', function (Blueprint $table) {
            $table->id();
            $table->foreignId('training_participant_id')->constrained()->cascadeOnDelete();
            $table->date('attendance_date');
            $table->string('status', 40)->default('present');
            $table->text('notes')->nullable();
            $this->governance($table);
            $table->unique(['training_participant_id', 'attendance_date'], 'training_attendance_unique');
        });

        Schema::create('training_certificates', function (Blueprint $table) {
            $table->id();
            $table->foreignId('training_participant_id')->constrained()->cascadeOnDelete();
            $table->string('certificate_number', 100)->unique();
            $table->date('issued_at')->nullable();
            $table->string('status', 40)->default('draft');
            $table->string('file_path')->nullable();
            $this->governance($table);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('training_certificates');
        Schema::dropIfExists('training_attendances');
        Schema::dropIfExists('training_participants');
        Schema::dropIfExists('training_sessions');
    }

    private function governance(Blueprint $table): void
    {
        $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
        $table->foreignId('updated_by')->nullable()->constrained('users')->nullOnDelete();
        $table->timestamps();
        $table->softDeletes();
    }
};
