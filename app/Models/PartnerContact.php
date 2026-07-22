<?php

namespace App\Models;

use App\Models\Concerns\HasGovernance;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class PartnerContact extends Model
{
    use HasFactory, HasGovernance;

    protected $fillable = ['partner_id', 'name', 'position', 'email', 'phone', 'is_primary', 'created_by', 'updated_by'];

    protected function casts(): array
    {
        return ['is_primary' => 'boolean'];
    }

    public function partner(): BelongsTo
    {
        return $this->belongsTo(Partner::class);
    }
}
