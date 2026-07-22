<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('document_folders', function (Blueprint $table) {
            $table->id();
            $table->foreignId('location_id')->nullable()->constrained()->nullOnDelete();
            $table->string('code', 80)->unique();
            $table->string('name', 180);
            $table->string('module_key', 80)->nullable();
            $table->text('description')->nullable();
            $this->governance($table);
        });

        Schema::create('managed_documents', function (Blueprint $table) {
            $table->id();
            $table->foreignId('document_folder_id')->nullable()->constrained()->nullOnDelete();
            $table->foreignId('location_id')->nullable()->constrained()->nullOnDelete();
            $table->string('reference', 100)->unique();
            $table->string('title', 220);
            $table->string('document_type', 100);
            $table->string('module_key', 80)->nullable();
            $table->string('related_type', 120)->nullable();
            $table->unsignedBigInteger('related_id')->nullable();
            $table->string('file_path');
            $table->string('original_name')->nullable();
            $table->string('mime_type', 120)->nullable();
            $table->unsignedBigInteger('file_size')->default(0);
            $table->string('confidentiality', 40)->default('internal');
            $table->string('validation_status', 40)->default('pending');
            $table->date('expires_at')->nullable();
            $this->governance($table);
            $table->index(['location_id', 'module_key', 'validation_status']);
        });

        Schema::create('document_validations', function (Blueprint $table) {
            $table->id();
            $table->foreignId('managed_document_id')->constrained()->cascadeOnDelete();
            $table->foreignId('validated_by')->nullable()->constrained('users')->nullOnDelete();
            $table->string('decision', 40)->default('pending');
            $table->text('comments')->nullable();
            $table->timestamp('validated_at')->nullable();
            $this->governance($table);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('document_validations');
        Schema::dropIfExists('managed_documents');
        Schema::dropIfExists('document_folders');
    }

    private function governance(Blueprint $table): void
    {
        $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
        $table->foreignId('updated_by')->nullable()->constrained('users')->nullOnDelete();
        $table->timestamps();
        $table->softDeletes();
    }
};
