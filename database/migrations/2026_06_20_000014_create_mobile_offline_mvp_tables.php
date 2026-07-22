<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('mobile_devices', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->nullable()->constrained()->nullOnDelete();
            $table->foreignId('location_id')->nullable()->constrained()->nullOnDelete();
            $table->string('device_uuid', 160)->unique();
            $table->string('device_name', 180);
            $table->string('platform', 60)->nullable();
            $table->string('app_version', 60)->nullable();
            $table->timestamp('last_seen_at')->nullable();
            $table->string('status', 40)->default('active');
            $this->governance($table);
        });

        Schema::create('offline_data_packages', function (Blueprint $table) {
            $table->id();
            $table->foreignId('location_id')->nullable()->constrained()->nullOnDelete();
            $table->string('package_key', 120)->unique();
            $table->string('module_key', 80);
            $table->json('payload')->nullable();
            $table->unsignedInteger('records_count')->default(0);
            $table->timestamp('generated_at')->nullable();
            $table->string('status', 40)->default('ready');
            $this->governance($table);
            $table->index(['location_id', 'module_key', 'status']);
        });

        Schema::create('sync_logs', function (Blueprint $table) {
            $table->id();
            $table->foreignId('mobile_device_id')->nullable()->constrained()->nullOnDelete();
            $table->foreignId('user_id')->nullable()->constrained()->nullOnDelete();
            $table->foreignId('location_id')->nullable()->constrained()->nullOnDelete();
            $table->string('sync_direction', 40)->default('pull');
            $table->string('module_key', 80)->nullable();
            $table->unsignedInteger('records_pushed')->default(0);
            $table->unsignedInteger('records_pulled')->default(0);
            $table->unsignedInteger('conflicts_count')->default(0);
            $table->string('status', 40)->default('success');
            $table->text('error_message')->nullable();
            $table->timestamp('synced_at')->nullable();
            $this->governance($table);
            $table->index(['location_id', 'module_key', 'status']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('sync_logs');
        Schema::dropIfExists('offline_data_packages');
        Schema::dropIfExists('mobile_devices');
    }

    private function governance(Blueprint $table): void
    {
        $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
        $table->foreignId('updated_by')->nullable()->constrained('users')->nullOnDelete();
        $table->timestamps();
        $table->softDeletes();
    }
};
