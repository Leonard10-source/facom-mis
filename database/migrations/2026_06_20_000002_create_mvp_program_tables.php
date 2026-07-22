<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('donors', function (Blueprint $table) {
            $table->id();
            $table->string('name', 180);
            $table->string('type', 80)->nullable();
            $table->string('email', 191)->nullable();
            $table->string('phone', 80)->nullable();
            $table->string('country', 120)->nullable();
            $table->text('notes')->nullable();
            $this->governance($table);
        });

        Schema::create('partners', function (Blueprint $table) {
            $table->id();
            $table->string('name', 180);
            $table->string('type', 100)->nullable();
            $table->string('contact_name', 180)->nullable();
            $table->string('email', 191)->nullable();
            $table->string('phone', 80)->nullable();
            $table->foreignId('location_id')->nullable()->constrained()->nullOnDelete();
            $this->governance($table);
        });

        Schema::create('vulnerability_categories', function (Blueprint $table) {
            $table->id();
            $table->string('code', 60)->unique();
            $table->string('name', 180);
            $table->text('description')->nullable();
            $this->governance($table);
        });

        Schema::create('households', function (Blueprint $table) {
            $table->id();
            $table->string('household_code', 80)->unique();
            $table->foreignId('location_id')->constrained()->cascadeOnDelete();
            $table->string('head_name', 180);
            $table->unsignedInteger('size')->default(1);
            $table->string('address')->nullable();
            $table->decimal('gps_latitude', 10, 7)->nullable();
            $table->decimal('gps_longitude', 10, 7)->nullable();
            $table->unsignedTinyInteger('vulnerability_score')->default(0);
            $table->string('workflow_status', 40)->default('draft');
            $this->governance($table);
        });

        Schema::create('beneficiaries', function (Blueprint $table) {
            $table->id();
            $table->string('unique_code', 80)->unique();
            $table->foreignId('household_id')->nullable()->constrained()->nullOnDelete();
            $table->foreignId('location_id')->constrained()->cascadeOnDelete();
            $table->foreignId('project_id')->nullable()->index();
            $table->string('category', 40)->default('individual');
            $table->string('first_name', 120);
            $table->string('last_name', 120);
            $table->string('gender', 30)->nullable();
            $table->date('birth_date')->nullable();
            $table->string('phone', 80)->nullable();
            $table->string('id_document_number', 120)->nullable();
            $table->string('photo_path')->nullable();
            $table->decimal('gps_latitude', 10, 7)->nullable();
            $table->decimal('gps_longitude', 10, 7)->nullable();
            $table->string('consent_status', 40)->default('pending');
            $table->string('workflow_status', 40)->default('draft');
            $this->governance($table);
            $table->index(['location_id', 'category', 'workflow_status']);
        });

        Schema::create('beneficiary_vulnerability_category', function (Blueprint $table) {
            $table->id();
            $table->foreignId('beneficiary_id');
            $table->foreignId('vulnerability_category_id');
            $table->timestamps();
            $table->unique(['beneficiary_id', 'vulnerability_category_id'], 'beneficiary_vulnerability_unique');
            $table->foreign('beneficiary_id', 'ben_vuln_beneficiary_fk')->references('id')->on('beneficiaries')->cascadeOnDelete();
            $table->foreign('vulnerability_category_id', 'ben_vuln_category_fk')->references('id')->on('vulnerability_categories')->cascadeOnDelete();
        });

        Schema::create('beneficiary_documents', function (Blueprint $table) {
            $table->id();
            $table->foreignId('beneficiary_id')->constrained()->cascadeOnDelete();
            $table->string('document_type', 100);
            $table->string('file_path');
            $table->string('original_name')->nullable();
            $table->string('validation_status', 40)->default('pending');
            $this->governance($table);
        });

        Schema::create('projects', function (Blueprint $table) {
            $table->id();
            $table->string('code', 80)->unique();
            $table->foreignId('location_id')->nullable()->constrained()->nullOnDelete();
            $table->string('title', 220);
            $table->text('objective')->nullable();
            $table->text('smart_objectives')->nullable();
            $table->date('start_date')->nullable();
            $table->date('end_date')->nullable();
            $table->decimal('planned_budget', 16, 2)->default(0);
            $table->string('currency', 10)->default('USD');
            $table->unsignedTinyInteger('progress')->default(0);
            $table->string('status', 40)->default('draft');
            $table->string('workflow_status', 40)->default('draft');
            $this->governance($table);
            $table->index(['location_id', 'status', 'workflow_status']);
        });

        Schema::table('beneficiaries', function (Blueprint $table) {
            $table->foreign('project_id')->references('id')->on('projects')->nullOnDelete();
        });

        Schema::create('project_donors', function (Blueprint $table) {
            $table->id();
            $table->foreignId('project_id')->constrained()->cascadeOnDelete();
            $table->foreignId('donor_id')->constrained()->cascadeOnDelete();
            $table->decimal('funding_amount', 16, 2)->default(0);
            $table->string('currency', 10)->default('USD');
            $table->timestamps();
            $table->unique(['project_id', 'donor_id']);
        });

        Schema::create('project_partners', function (Blueprint $table) {
            $table->id();
            $table->foreignId('project_id')->constrained()->cascadeOnDelete();
            $table->foreignId('partner_id')->constrained()->cascadeOnDelete();
            $table->string('role', 120)->nullable();
            $table->timestamps();
            $table->unique(['project_id', 'partner_id']);
        });

        Schema::create('activities', function (Blueprint $table) {
            $table->id();
            $table->foreignId('project_id')->constrained()->cascadeOnDelete();
            $table->foreignId('location_id')->nullable()->constrained()->nullOnDelete();
            $table->string('title', 220);
            $table->text('description')->nullable();
            $table->date('planned_start_date')->nullable();
            $table->date('planned_end_date')->nullable();
            $table->date('actual_start_date')->nullable();
            $table->date('actual_end_date')->nullable();
            $table->unsignedTinyInteger('progress')->default(0);
            $table->string('status', 40)->default('planned');
            $this->governance($table);
        });

        Schema::create('deliverables', function (Blueprint $table) {
            $table->id();
            $table->foreignId('project_id')->constrained()->cascadeOnDelete();
            $table->string('title', 220);
            $table->date('due_date')->nullable();
            $table->string('status', 40)->default('pending');
            $this->governance($table);
        });

        Schema::create('milestones', function (Blueprint $table) {
            $table->id();
            $table->foreignId('project_id')->constrained()->cascadeOnDelete();
            $table->string('title', 220);
            $table->date('due_date')->nullable();
            $table->date('completed_at')->nullable();
            $table->string('status', 40)->default('pending');
            $this->governance($table);
        });

        Schema::create('workplans', function (Blueprint $table) {
            $table->id();
            $table->foreignId('project_id')->constrained()->cascadeOnDelete();
            $table->string('period', 80);
            $table->json('plan')->nullable();
            $table->string('status', 40)->default('draft');
            $this->governance($table);
        });

        Schema::create('intervention_histories', function (Blueprint $table) {
            $table->id();
            $table->foreignId('beneficiary_id')->constrained()->cascadeOnDelete();
            $table->foreignId('project_id')->nullable()->constrained()->nullOnDelete();
            $table->foreignId('activity_id')->nullable()->constrained()->nullOnDelete();
            $table->date('intervention_date');
            $table->string('intervention_type', 120);
            $table->text('description')->nullable();
            $table->decimal('assistance_value', 14, 2)->nullable();
            $table->string('currency', 10)->default('USD');
            $this->governance($table);
        });

        Schema::create('indicators', function (Blueprint $table) {
            $table->id();
            $table->foreignId('project_id')->constrained()->cascadeOnDelete();
            $table->string('code', 80);
            $table->string('name', 220);
            $table->string('type', 40)->default('quantitative');
            $table->string('unit', 80)->nullable();
            $table->decimal('baseline_value', 16, 2)->nullable();
            $table->decimal('target_value', 16, 2)->nullable();
            $table->string('frequency', 80)->nullable();
            $table->text('definition')->nullable();
            $this->governance($table);
            $table->unique(['project_id', 'code']);
        });

        Schema::create('indicator_targets', function (Blueprint $table) {
            $table->id();
            $table->foreignId('indicator_id')->constrained()->cascadeOnDelete();
            $table->string('period', 80);
            $table->decimal('target_value', 16, 2);
            $table->foreignId('location_id')->nullable()->constrained()->nullOnDelete();
            $this->governance($table);
        });

        Schema::create('indicator_achievements', function (Blueprint $table) {
            $table->id();
            $table->foreignId('indicator_id')->constrained()->cascadeOnDelete();
            $table->string('period', 80);
            $table->decimal('achieved_value', 16, 2);
            $table->date('reported_at');
            $table->foreignId('location_id')->nullable()->constrained()->nullOnDelete();
            $table->text('comments')->nullable();
            $this->governance($table);
        });

        Schema::create('surveys', function (Blueprint $table) {
            $table->id();
            $table->foreignId('project_id')->nullable()->constrained()->nullOnDelete();
            $table->string('title', 220);
            $table->string('survey_type', 80)->default('baseline');
            $table->date('starts_at')->nullable();
            $table->date('ends_at')->nullable();
            $table->string('status', 40)->default('draft');
            $this->governance($table);
        });

        Schema::create('evaluations', function (Blueprint $table) {
            $table->id();
            $table->foreignId('project_id')->constrained()->cascadeOnDelete();
            $table->string('evaluation_type', 80);
            $table->string('title', 220);
            $table->date('evaluation_date')->nullable();
            $table->text('findings')->nullable();
            $table->text('recommendations')->nullable();
            $this->governance($table);
        });

        Schema::create('lessons_learned', function (Blueprint $table) {
            $table->id();
            $table->foreignId('project_id')->nullable()->constrained()->nullOnDelete();
            $table->string('title', 220);
            $table->text('lesson')->nullable();
            $table->text('recommendation')->nullable();
            $table->string('status', 40)->default('open');
            $this->governance($table);
        });
    }

    public function down(): void
    {
        foreach ([
            'lessons_learned',
            'evaluations',
            'surveys',
            'indicator_achievements',
            'indicator_targets',
            'indicators',
            'intervention_histories',
            'workplans',
            'milestones',
            'deliverables',
            'activities',
            'project_partners',
            'project_donors',
            'projects',
            'beneficiary_documents',
            'beneficiary_vulnerability_category',
            'beneficiaries',
            'households',
            'vulnerability_categories',
            'partners',
            'donors',
        ] as $table) {
            Schema::dropIfExists($table);
        }
    }

    private function governance(Blueprint $table): void
    {
        $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
        $table->foreignId('updated_by')->nullable()->constrained('users')->nullOnDelete();
        $table->timestamps();
        $table->softDeletes();
    }
};
