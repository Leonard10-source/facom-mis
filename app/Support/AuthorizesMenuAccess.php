<?php

namespace App\Support;

use Illuminate\Http\Request;

trait AuthorizesMenuAccess
{
    protected function authorizeMenu(Request $request, string $menuKey, string $ability): void
    {
        abort_unless($request->user()?->canAccess($menuKey, $ability), 403, 'Acces refuse.');
    }
}
