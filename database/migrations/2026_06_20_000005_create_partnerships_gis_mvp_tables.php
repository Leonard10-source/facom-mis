<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('partner_contacts', function (Blueprint $table) {
            $table->id();
            $table->foreignId('partner_id')->constrained()->cascadeOnDelete();
            $table->string('name', 180);
            $table->string('position', 140)->nullable();
            $table->string('email', 191)->nullable();
            $table->string('phone', 80)->nullable();
            $table->boolean('is_primary')->default(false);
            $this->governance($table);
        });

        Schema::create('partnership_agreements', function (Blueprint $table) {
            $table->id();
            $table->foreignId('partner_id')->constrained()->cascadeOnDelete();
            $table->foreignId('project_id')->nullable()->constrained()->nullOnDelete();
            $table->string('code', 80)->unique();
            $table->string('title', 220);
            $table->string('agreement_type', 100)->nullable();
            $table->date('start_date')->nullable();
            $table->date('end_date')->nullable();
            $table->decimal('value_amount', 16, 2)->default(0);
            $table->string('currency', 10)->default('USD');
            $table->string('status', 40)->default('draft');
            $table->string('workflow_status', 40)->default('draft');
            $this->governance($table);
            $table->index(['partner_id', 'status', 'workflow_status']);
        });

        Schema::create('gis_layers', function (Blueprint $table) {
            $table->id();
            $table->foreignId('location_id')->nullable()->constrained()->nullOnDelete();
            $table->string('code', 80)->unique();
            $table->string('name', 180);
            $table->string('layer_type', 80)->default('operational');
            $table->text('description')->nullable();
            $table->boolean('is_public')->default(false);
            $this->governance($table);
        });

        Schema::create('gis_features', function (Blueprint $table) {
            $table->id();
            $table->foreignId('gis_layer_id')->constrained()->cascadeOnDelete();
            $table->foreignId('location_id')->nullable()->constrained()->nullOnDelete();
            $table->foreignId('project_id')->nullable()->constrained()->nullOnDelete();
            $table->string('name', 180);
            $table->string('feature_type', 80)->default('point');
            $table->decimal('latitude', 10, 7)->nullable();
            $table->decimal('longitude', 10, 7)->nullable();
            $table->string('risk_level', 40)->default('normal');
            $table->json('properties')->nullable();
            $table->string('status', 40)->default('active');
            $this->governance($table);
            $table->index(['location_id', 'feature_type', 'risk_level']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('gis_features');
        Schema::dropIfExists('gis_layers');
        Schema::dropIfExists('partnership_agreements');
        Schema::dropIfExists('partner_contacts');
    }

    private function governance(Blueprint $table): void
    {
        $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
        $table->foreignId('updated_by')->nullable()->constrained('users')->nullOnDelete();
        $table->timestamps();
        $table->softDeletes();
    }
};
