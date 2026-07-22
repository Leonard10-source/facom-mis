<?php

namespace App\Models;

use App\Models\Concerns\HasGovernance;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class ManagedDocument extends Model
{
    use HasFactory, HasGovernance;

    protected $fillable = ['document_folder_id', 'location_id', 'reference', 'title', 'document_type', 'module_key', 'related_type', 'related_id', 'file_path', 'original_name', 'mime_type', 'file_size', 'confidentiality', 'validation_status', 'expires_at', 'created_by', 'updated_by'];

    protected function casts(): array
    {
        return ['expires_at' => 'date'];
    }

    public function folder(): BelongsTo
    {
        return $this->belongsTo(DocumentFolder::class, 'document_folder_id');
    }

    public function location(): BelongsTo
    {
        return $this->belongsTo(Location::class);
    }

    public function validations(): HasMany
    {
        return $this->hasMany(DocumentValidation::class);
    }

    public function scopeVisibleFor(Builder $query, User $user): Builder
    {
        return $user->isGlobalAdmin() ? $query : $query->where('location_id', $user->location_id);
    }
}
