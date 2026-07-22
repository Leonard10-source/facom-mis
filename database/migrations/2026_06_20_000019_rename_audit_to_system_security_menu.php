<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        DB::table('menus')->where('key', 'audit')->update([
            'name' => 'Securite systeme',
            'description' => 'Incidents, verrouillage des comptes, journaux et actions sensibles.',
            'color' => 'red',
            'updated_at' => now(),
        ]);
    }

    public function down(): void
    {
        DB::table('menus')->where('key', 'audit')->update([
            'name' => 'Audit systeme',
            'description' => 'Traces, incidents, controles et actions sensibles.',
            'color' => 'red',
            'updated_at' => now(),
        ]);
    }
};
