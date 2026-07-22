<?php

namespace App\Models;

use App\Models\Concerns\HasGovernance;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Household extends Model
{
    use HasFactory, HasGovernance;

    protected $fillable = ['household_code', 'location_id', 'head_name', 'size', 'address', 'gps_latitude', 'gps_longitude', 'vulnerability_score', 'workflow_status', 'created_by', 'updated_by'];

    public function location(): BelongsTo
    {
        return $this->belongsTo(Location::class);
    }

    public function beneficiaries(): HasMany
    {
        return $this->hasMany(Beneficiary::class);
    }
}
