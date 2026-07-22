<?php

namespace App\Models;

use App\Models\Concerns\HasGovernance;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class PublicPost extends Model
{
    use HasFactory, HasGovernance;

    protected $fillable = ['slug', 'title', 'post_type', 'language', 'excerpt', 'content', 'cover_image_path', 'status', 'published_at', 'created_by', 'updated_by'];

    protected function casts(): array
    {
        return ['published_at' => 'datetime'];
    }
}
