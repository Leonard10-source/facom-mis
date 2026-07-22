<?php

namespace App\Models;

use App\Models\Concerns\HasGovernance;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class RiskMitigation extends Model
{
    use HasFactory, HasGovernance;

    protected $fillable = ['risk_register_id', 'action', 'description', 'responsible_name', 'due_date', 'completed_at', 'status', 'created_by', 'updated_by'];

    protected function casts(): array
    {
        return [
            'due_date' => 'date',
            'completed_at' => 'date',
        ];
    }

    public function risk(): BelongsTo
    {
        return $this->belongsTo(RiskRegister::class, 'risk_register_id');
    }
}
