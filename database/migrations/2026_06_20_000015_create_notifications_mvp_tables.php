<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('notification_rules', function (Blueprint $table) {
            $table->id();
            $table->foreignId('location_id')->nullable()->constrained()->nullOnDelete();
            $table->string('module_key', 80);
            $table->string('rule_name', 180);
            $table->string('trigger_event', 120);
            $table->string('severity', 40)->default('info');
            $table->json('channels')->nullable();
            $table->text('condition_notes')->nullable();
            $table->boolean('is_active')->default(true);
            $this->governance($table);
            $table->index(['location_id', 'module_key', 'severity', 'is_active'], 'notif_rules_lookup_idx');
        });

        Schema::create('notification_recipients', function (Blueprint $table) {
            $table->id();
            $table->foreignId('notification_rule_id')->constrained()->cascadeOnDelete();
            $table->foreignId('user_id')->nullable()->constrained()->nullOnDelete();
            $table->foreignId('location_id')->nullable()->constrained()->nullOnDelete();
            $table->string('recipient_type', 60)->default('user');
            $table->string('recipient_name', 180)->nullable();
            $table->string('email', 180)->nullable();
            $table->string('phone', 80)->nullable();
            $table->boolean('is_active')->default(true);
            $this->governance($table);
        });

        Schema::create('critical_alerts', function (Blueprint $table) {
            $table->id();
            $table->foreignId('notification_rule_id')->nullable()->constrained()->nullOnDelete();
            $table->foreignId('location_id')->nullable()->constrained()->nullOnDelete();
            $table->foreignId('assigned_to')->nullable()->constrained('users')->nullOnDelete();
            $table->string('module_key', 80);
            $table->string('title', 220);
            $table->text('message')->nullable();
            $table->string('severity', 40)->default('warning');
            $table->string('status', 40)->default('open');
            $table->timestamp('acknowledged_at')->nullable();
            $table->timestamp('resolved_at')->nullable();
            $this->governance($table);
            $table->index(['location_id', 'module_key', 'severity', 'status']);
        });

        Schema::create('notification_deliveries', function (Blueprint $table) {
            $table->id();
            $table->foreignId('critical_alert_id')->nullable()->constrained()->nullOnDelete();
            $table->foreignId('notification_rule_id')->nullable()->constrained()->nullOnDelete();
            $table->foreignId('notification_recipient_id')->nullable()->constrained()->nullOnDelete();
            $table->string('channel', 40)->default('in_app');
            $table->string('recipient', 180)->nullable();
            $table->string('status', 40)->default('queued');
            $table->text('error_message')->nullable();
            $table->timestamp('sent_at')->nullable();
            $this->governance($table);
            $table->index(['channel', 'status', 'sent_at']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('notification_deliveries');
        Schema::dropIfExists('critical_alerts');
        Schema::dropIfExists('notification_recipients');
        Schema::dropIfExists('notification_rules');
    }

    private function governance(Blueprint $table): void
    {
        $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
        $table->foreignId('updated_by')->nullable()->constrained('users')->nullOnDelete();
        $table->timestamps();
        $table->softDeletes();
    }
};
