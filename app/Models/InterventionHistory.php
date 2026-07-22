<?php

namespace App\Models;

use App\Models\Concerns\HasGovernance;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class InterventionHistory extends Model
{
    use HasFactory, HasGovernance;

    protected $fillable = ['beneficiary_id', 'project_id', 'activity_id', 'intervention_date', 'intervention_type', 'description', 'assistance_value', 'currency', 'created_by', 'updated_by'];

    protected function casts(): array
    {
        return ['intervention_date' => 'date', 'assistance_value' => 'decimal:2'];
    }

    public function beneficiary(): BelongsTo
    {
        return $this->belongsTo(Beneficiary::class);
    }
}
