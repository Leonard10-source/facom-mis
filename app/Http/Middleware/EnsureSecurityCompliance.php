<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class EnsureSecurityCompliance
{
    private const ALLOWED_PATHS = [
        'api/me',
        'api/logout',
        'api/profile',
        'api/mfa/setup',
        'api/mfa/confirm',
        'api/mfa/disable',
    ];

    public function handle(Request $request, Closure $next): Response
    {
        $user = $request->user();
        if (! $user || ! $request->is('api/*')) {
            return $next($request);
        }

        if ($this->isAllowedPath($request)) {
            return $next($request);
        }

        $enforcePassword = (bool) config('facom_security.password.enforce_change', false);
        $enforceMfa = (bool) config('facom_security.mfa.enforce', false);

        if ($enforcePassword && $user->passwordIsExpired()) {
            return response()->json([
                'message' => 'Changement de mot de passe obligatoire avant de continuer.',
                'security_gate' => 'password_change',
                'csrf_token' => csrf_token(),
            ], 403);
        }

        if ($enforceMfa && $user->mfaIsRecommended() && ! $user->mfaIsActive()) {
            return response()->json([
                'message' => 'Activation MFA obligatoire pour ce role administrateur.',
                'security_gate' => 'mfa_setup',
                'csrf_token' => csrf_token(),
            ], 403);
        }

        return $next($request);
    }

    private function isAllowedPath(Request $request): bool
    {
        $path = trim($request->path(), '/');

        foreach (self::ALLOWED_PATHS as $allowed) {
            if ($path === $allowed) {
                return true;
            }
        }

        return false;
    }
}
