<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;

class TelegramWorkerAuth
{
    public function handle(Request $request, Closure $next)
    {
        $token = config('telegram.login_token');
        abort_unless($token && hash_equals($token, $request->bearerToken() ?? ''), 401);
        return $next($request)->header('Cache-Control', 'no-store');
    }
}
