<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('bi_snapshots', function (Blueprint $table) {
            $table->id();
            $table->foreignId('location_id')->nullable()->constrained()->nullOnDelete();
            $table->string('period', 80);
            $table->string('scope', 80)->default('global');
            $table->json('metrics');
            $table->timestamp('generated_at')->nullable();
            $this->governance($table);
            $table->index(['location_id', 'period', 'scope']);
        });

        Schema::create('bi_exports', function (Blueprint $table) {
            $table->id();
            $table->foreignId('location_id')->nullable()->constrained()->nullOnDelete();
            $table->string('report_type', 100);
            $table->string('format', 20)->default('csv');
            $table->string('file_path')->nullable();
            $table->string('status', 40)->default('generated');
            $table->timestamp('generated_at')->nullable();
            $this->governance($table);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('bi_exports');
        Schema::dropIfExists('bi_snapshots');
    }

    private function governance(Blueprint $table): void
    {
        $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
        $table->foreignId('updated_by')->nullable()->constrained('users')->nullOnDelete();
        $table->timestamps();
        $table->softDeletes();
    }
};
