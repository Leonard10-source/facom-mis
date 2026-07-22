<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('security_incidents', function (Blueprint $table) {
            $table->id();
            $table->foreignId('location_id')->nullable()->constrained()->nullOnDelete();
            $table->string('reference', 100)->unique();
            $table->string('title', 220);
            $table->string('severity', 40)->default('medium');
            $table->string('category', 100)->nullable();
            $table->text('description')->nullable();
            $table->text('mitigation')->nullable();
            $table->string('status', 40)->default('open');
            $this->governance($table);
            $table->index(['location_id', 'severity', 'status']);
        });

        Schema::create('access_reviews', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->foreignId('reviewed_by')->nullable()->constrained('users')->nullOnDelete();
            $table->date('reviewed_at')->nullable();
            $table->string('decision', 40)->default('pending');
            $table->text('notes')->nullable();
            $this->governance($table);
            $table->index(['user_id', 'decision']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('access_reviews');
        Schema::dropIfExists('security_incidents');
    }

    private function governance(Blueprint $table): void
    {
        $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
        $table->foreignId('updated_by')->nullable()->constrained('users')->nullOnDelete();
        $table->timestamps();
        $table->softDeletes();
    }
};
