<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('cash_journal_entries', function (Blueprint $table) {
            $table->id();
            $table->foreignId('project_id')->nullable()->constrained()->nullOnDelete();
            $table->foreignId('location_id')->nullable()->constrained()->nullOnDelete();
            $table->date('entry_date');
            $table->string('reference', 100)->unique();
            $table->string('cashbox', 120)->default('Caisse principale');
            $table->string('entry_type', 40);
            $table->string('category', 120)->nullable();
            $table->string('description', 255);
            $table->decimal('amount', 16, 2);
            $table->string('currency', 10)->default('USD');
            $table->decimal('exchange_rate', 16, 6)->default(1);
            $table->decimal('amount_usd', 16, 2)->default(0);
            $table->string('payment_method', 80)->default('cash');
            $table->string('counterparty', 180)->nullable();
            $table->string('status', 40)->default('posted');
            $table->text('notes')->nullable();
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->foreignId('updated_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
            $table->softDeletes();
            $table->index(['location_id', 'entry_date', 'entry_type'], 'cash_journal_lookup_idx');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('cash_journal_entries');
    }
};
