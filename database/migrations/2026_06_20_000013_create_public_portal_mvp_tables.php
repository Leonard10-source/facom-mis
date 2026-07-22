<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('public_pages', function (Blueprint $table) {
            $table->id();
            $table->string('slug', 160)->unique();
            $table->string('title', 220);
            $table->string('language', 10)->default('fr');
            $table->text('excerpt')->nullable();
            $table->longText('content')->nullable();
            $table->string('status', 40)->default('draft');
            $table->timestamp('published_at')->nullable();
            $this->governance($table);
            $table->index(['status', 'language']);
        });

        Schema::create('public_posts', function (Blueprint $table) {
            $table->id();
            $table->string('slug', 180)->unique();
            $table->string('title', 220);
            $table->string('post_type', 80)->default('news');
            $table->string('language', 10)->default('fr');
            $table->text('excerpt')->nullable();
            $table->longText('content')->nullable();
            $table->string('cover_image_path')->nullable();
            $table->string('status', 40)->default('draft');
            $table->timestamp('published_at')->nullable();
            $this->governance($table);
            $table->index(['post_type', 'status', 'language']);
        });

        Schema::create('contact_requests', function (Blueprint $table) {
            $table->id();
            $table->string('full_name', 180);
            $table->string('email', 191);
            $table->string('phone', 80)->nullable();
            $table->string('subject', 220);
            $table->text('message');
            $table->string('source', 80)->default('public_portal');
            $table->string('status', 40)->default('new');
            $table->foreignId('assigned_to')->nullable()->constrained('users')->nullOnDelete();
            $this->governance($table);
            $table->index(['status', 'source']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('contact_requests');
        Schema::dropIfExists('public_posts');
        Schema::dropIfExists('public_pages');
    }

    private function governance(Blueprint $table): void
    {
        $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
        $table->foreignId('updated_by')->nullable()->constrained('users')->nullOnDelete();
        $table->timestamps();
        $table->softDeletes();
    }
};
