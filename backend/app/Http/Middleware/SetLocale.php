<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/** Uses the Accept-Language header sent by the app (en | hi | mr) for API messages. */
class SetLocale
{
    public const SUPPORTED = ['en', 'hi', 'mr'];

    public function handle(Request $request, Closure $next): Response
    {
        $lang = strtolower(substr((string) $request->header('Accept-Language', 'en'), 0, 2));
        app()->setLocale(in_array($lang, self::SUPPORTED, true) ? $lang : 'en');

        return $next($request);
    }
}
