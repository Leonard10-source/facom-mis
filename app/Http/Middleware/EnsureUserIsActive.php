<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Symfony\Component\HttpFoundation\Response;

class EnsureUserIsActive
{
    public function handle(Request $request, Closure $next): Response
    {
        $user = $request->user();

        if ($user && (! $user->is_active || $user->isLocked())) {
            Auth::guard('web')->logout();

            if ($request->hasSession()) {
                $request->session()->invalidate();
                $request->session()->regenerateToken();
            }

            $locked = $user->isLocked();
            $message = $locked
                ? 'Compte verrouille — contactez l\'administrateur systeme.'
                : 'Ce compte est desactive.';

            if ($request->expectsJson() || $request->is('api/*')) {
                return response()->json([
                    'message' => $message,
                    'locked' => $locked,
                    'csrf_token' => csrf_token(),
                ], $locked ? 423 : 403);
            }

            return redirect('/login');
        }

        return $next($request);
    }
}
