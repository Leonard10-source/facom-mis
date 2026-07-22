<?php

namespace App\Models;

// use Illuminate\Contracts\Auth\MustVerifyEmail;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Crypt;

class User extends Authenticatable
{
    /** @use HasFactory<\Database\Factories\UserFactory> */
    use HasFactory, Notifiable;

    public const MAX_FAILED_LOGIN_ATTEMPTS = 5;

    protected $fillable = [
        'location_id',
        'name',
        'email',
        'password',
        'password_changed_at',
        'must_change_password',
        'role',
        'phone',
        'job_title',
        'is_active',
        'failed_login_attempts',
        'locked_at',
        'locked_reason',
        'locked_by',
        'mfa_enabled',
        'mfa_secret',
        'mfa_confirmed_at',
        'last_login_at',
    ];

    protected $hidden = [
        'password',
        'remember_token',
        'mfa_secret',
    ];

    protected $appends = [
        'mfa_active',
        'password_expired',
        'mfa_recommended',
    ];

    protected function casts(): array
    {
        return [
            'email_verified_at' => 'datetime',
            'is_active' => 'boolean',
            'must_change_password' => 'boolean',
            'mfa_enabled' => 'boolean',
            'failed_login_attempts' => 'integer',
            'locked_at' => 'datetime',
            'password_changed_at' => 'datetime',
            'mfa_confirmed_at' => 'datetime',
            'last_login_at' => 'datetime',
            'password' => 'hashed',
        ];
    }

    public function location(): BelongsTo
    {
        return $this->belongsTo(Location::class);
    }

    public function lockedByUser(): BelongsTo
    {
        return $this->belongsTo(self::class, 'locked_by');
    }

    public function isLocked(): bool
    {
        return $this->locked_at !== null;
    }

    public function registerFailedLogin(): bool
    {
        $attempts = (int) $this->failed_login_attempts + 1;
        $payload = ['failed_login_attempts' => $attempts];

        if ($attempts >= self::MAX_FAILED_LOGIN_ATTEMPTS) {
            $payload['locked_at'] = now();
            $payload['locked_reason'] = 'Trop de tentatives de connexion ('.self::MAX_FAILED_LOGIN_ATTEMPTS.' echecs).';
            $payload['locked_by'] = null;
        }

        $this->forceFill($payload)->save();

        return $this->isLocked();
    }

    public function clearLoginFailures(): void
    {
        if ((int) $this->failed_login_attempts === 0 && ! $this->isLocked()) {
            return;
        }

        $this->forceFill([
            'failed_login_attempts' => 0,
            'locked_at' => null,
            'locked_reason' => null,
            'locked_by' => null,
        ])->save();
    }

    public function lockAccount(?string $reason = null, ?int $lockedBy = null): void
    {
        $this->forceFill([
            'locked_at' => now(),
            'locked_reason' => $reason ?: 'Verrouille par un administrateur.',
            'locked_by' => $lockedBy,
        ])->save();
    }

    public function unlockAccount(): void
    {
        $this->forceFill([
            'failed_login_attempts' => 0,
            'locked_at' => null,
            'locked_reason' => null,
            'locked_by' => null,
        ])->save();
    }

    public function markPasswordChanged(bool $forceNextChange = false): void
    {
        $this->forceFill([
            'password_changed_at' => now(),
            'must_change_password' => $forceNextChange,
        ])->save();
    }

    public function passwordIsExpired(): bool
    {
        if ($this->must_change_password) {
            return true;
        }

        $maxAge = (int) config('facom_security.password.max_age_days', 90);
        if ($maxAge <= 0 || ! $this->password_changed_at) {
            return false;
        }

        return $this->password_changed_at->lt(now()->subDays($maxAge));
    }

    public function getPasswordExpiredAttribute(): bool
    {
        return $this->passwordIsExpired();
    }

    public function mfaIsActive(): bool
    {
        return (bool) $this->mfa_enabled && filled($this->mfa_secret) && $this->mfa_confirmed_at !== null;
    }

    public function getMfaActiveAttribute(): bool
    {
        return $this->mfaIsActive();
    }

    public function mfaIsRecommended(): bool
    {
        $roles = config('facom_security.mfa.required_roles', ['Super Admin', 'Admin']);

        return in_array($this->role, $roles, true);
    }

    public function getMfaRecommendedAttribute(): bool
    {
        return $this->mfaIsRecommended();
    }

    public function setMfaSecretPlain(?string $secret): void
    {
        $this->mfa_secret = filled($secret) ? Crypt::encryptString($secret) : null;
    }

    public function mfaSecretPlain(): ?string
    {
        if (! filled($this->mfa_secret)) {
            return null;
        }

        try {
            return Crypt::decryptString($this->mfa_secret);
        } catch (\Throwable) {
            return null;
        }
    }

    public function permissions(): HasMany
    {
        return $this->hasMany(Permission::class);
    }

    public function isGlobalAdmin(): bool
    {
        return in_array($this->role, ['Super Admin', 'Admin'], true);
    }

    public function canAccess(string $menuKey, string $ability): bool
    {
        if ($this->role === 'Super Admin') {
            return true;
        }

        $column = 'can_'.$ability;

        if (! in_array($column, ['can_create', 'can_read', 'can_update', 'can_delete', 'can_approve', 'can_export'], true)) {
            return false;
        }

        $version = Cache::get('facom_permissions_version', 1);
        $key = implode(':', ['permissions', $version, $this->id, $this->role, $menuKey, $ability]);

        return Cache::remember($key, now()->addMinutes(15), fn () => Permission::query()
            ->whereHas('menu', fn ($query) => $query->where('key', $menuKey))
            ->where(function ($query) {
                $query->where('user_id', $this->id)
                    ->orWhere(function ($query) {
                        $query->whereNull('user_id')->where('role', $this->role);
                    });
            })
            ->where($column, true)
            ->exists());
    }
}
