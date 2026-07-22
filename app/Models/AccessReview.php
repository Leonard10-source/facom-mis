<?php

namespace App\Models;

use App\Models\Concerns\HasGovernance;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class AccessReview extends Model
{
    use HasFactory, HasGovernance;

    protected $fillable = ['user_id', 'reviewed_by', 'reviewed_at', 'decision', 'notes', 'created_by', 'updated_by'];

    protected function casts(): array
    {
        return ['reviewed_at' => 'date'];
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function reviewer(): BelongsTo
    {
        return $this->belongsTo(User::class, 'reviewed_by');
    }
}
