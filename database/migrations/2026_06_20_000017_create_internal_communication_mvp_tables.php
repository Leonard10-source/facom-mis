<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('communication_groups', function (Blueprint $table) {
            $table->id();
            $table->foreignId('location_id')->nullable()->constrained()->nullOnDelete();
            $table->string('name', 180);
            $table->string('group_type', 80)->default('team');
            $table->text('description')->nullable();
            $table->boolean('is_active')->default(true);
            $this->governance($table);
            $table->index(['location_id', 'group_type', 'is_active'], 'comm_groups_lookup_idx');
        });

        Schema::create('communication_messages', function (Blueprint $table) {
            $table->id();
            $table->foreignId('communication_group_id')->nullable()->constrained()->nullOnDelete();
            $table->foreignId('sender_id')->nullable()->constrained('users')->nullOnDelete();
            $table->foreignId('location_id')->nullable()->constrained()->nullOnDelete();
            $table->string('subject', 220);
            $table->text('body');
            $table->string('priority', 40)->default('normal');
            $table->string('status', 40)->default('sent');
            $table->timestamp('sent_at')->nullable();
            $this->governance($table);
            $table->index(['location_id', 'priority', 'status'], 'comm_messages_lookup_idx');
        });

        Schema::create('message_recipients', function (Blueprint $table) {
            $table->id();
            $table->foreignId('communication_message_id')->constrained()->cascadeOnDelete();
            $table->foreignId('user_id')->nullable()->constrained()->nullOnDelete();
            $table->string('recipient_role', 80)->nullable();
            $table->foreignId('location_id')->nullable()->constrained()->nullOnDelete();
            $table->timestamp('read_at')->nullable();
            $table->timestamp('acknowledged_at')->nullable();
            $table->string('status', 40)->default('unread');
            $this->governance($table);
            $table->index(['user_id', 'status'], 'msg_recip_user_status_idx');
        });

        Schema::create('internal_announcements', function (Blueprint $table) {
            $table->id();
            $table->foreignId('location_id')->nullable()->constrained()->nullOnDelete();
            $table->foreignId('published_by')->nullable()->constrained('users')->nullOnDelete();
            $table->string('title', 220);
            $table->text('content');
            $table->string('audience', 80)->default('all');
            $table->string('priority', 40)->default('normal');
            $table->string('status', 40)->default('draft');
            $table->timestamp('published_at')->nullable();
            $this->governance($table);
            $table->index(['location_id', 'audience', 'status'], 'announcements_lookup_idx');
        });

        Schema::create('announcement_reads', function (Blueprint $table) {
            $table->id();
            $table->foreignId('internal_announcement_id')->constrained()->cascadeOnDelete();
            $table->foreignId('user_id')->nullable()->constrained()->nullOnDelete();
            $table->timestamp('read_at')->nullable();
            $table->timestamp('acknowledged_at')->nullable();
            $table->string('status', 40)->default('read');
            $this->governance($table);
            $table->index(['internal_announcement_id', 'user_id'], 'ann_reads_lookup_idx');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('announcement_reads');
        Schema::dropIfExists('internal_announcements');
        Schema::dropIfExists('message_recipients');
        Schema::dropIfExists('communication_messages');
        Schema::dropIfExists('communication_groups');
    }

    private function governance(Blueprint $table): void
    {
        $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
        $table->foreignId('updated_by')->nullable()->constrained('users')->nullOnDelete();
        $table->timestamps();
        $table->softDeletes();
    }
};
