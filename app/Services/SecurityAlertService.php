<?php

namespace App\Services;

use App\Models\AuditLog;
use App\Models\CriticalAlert;
use App\Models\User;
use Illuminate\Http\Request;

class SecurityAlertService
{
    public function onFailedLogin(Request $request, ?User $user): void
    {
        $window = now()->subMinutes((int) config('facom_security.alerts.window_minutes', 60));
        $ip = (string) $request->ip();
        $ipThreshold = (int) config('facom_security.alerts.failed_logins_per_ip', 8);
        $accountThreshold = (int) config('facom_security.alerts.failed_logins_per_account', 5);

        $ipFailures = AuditLog::query()
            ->whereIn('action', ['auth.login_failed', 'auth.login_blocked', 'security.auto_lock'])
            ->where('ip_address', $ip)
            ->where('created_at', '>=', $window)
            ->count();

        if ($ipFailures >= $ipThreshold) {
            $this->raiseOnce(
                fingerprint: 'ip:'.$ip,
                title: 'Pic d\'echecs de connexion (IP)',
                message: "L'adresse IP {$ip} a cumulé {$ipFailures} echecs de connexion dans la fenetre de surveillance.",
                severity: 'critical',
                locationId: $user?->location_id,
            );
        }

        if ($user) {
            $accountFailures = AuditLog::query()
                ->whereIn('action', ['auth.login_failed', 'auth.login_blocked', 'security.auto_lock'])
                ->where('user_id', $user->id)
                ->where('created_at', '>=', $window)
                ->count();

            if ($accountFailures >= $accountThreshold || $user->isLocked()) {
                $this->raiseOnce(
                    fingerprint: 'user:'.$user->id,
                    title: $user->isLocked()
                        ? 'Compte verrouille automatiquement'
                        : 'Pic d\'echecs de connexion (compte)',
                    message: $user->isLocked()
                        ? "Le compte {$user->email} a ete verrouille apres trop de tentatives."
                        : "Le compte {$user->email} cumule {$accountFailures} echecs de connexion.",
                    severity: $user->isLocked() ? 'critical' : 'warning',
                    locationId: $user->location_id,
                );
            }
        }
    }

    private function raiseOnce(string $fingerprint, string $title, string $message, string $severity, ?int $locationId): void
    {
        $cooldown = now()->subMinutes((int) config('facom_security.alerts.cooldown_minutes', 60));

        $exists = CriticalAlert::query()
            ->where('module_key', 'audit')
            ->where('title', $title)
            ->where('message', 'like', '%'.$fingerprint.'%')
            ->where('created_at', '>=', $cooldown)
            ->whereIn('status', ['open', 'acknowledged'])
            ->exists();

        if ($exists) {
            return;
        }

        CriticalAlert::query()->create([
            'module_key' => 'audit',
            'title' => $title,
            'message' => $message.' ['.$fingerprint.']',
            'severity' => $severity,
            'status' => 'open',
            'location_id' => $locationId,
        ]);
    }
}
