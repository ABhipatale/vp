<?php

return [
    'paths' => ['api/*', 'storage/*'],
    'allowed_methods' => ['*'],
    'allowed_origins' => array_filter(array_map('trim', explode(',', env('CORS_ALLOWED_ORIGINS', env('FRONTEND_URL', 'http://localhost:5173'))))),
    // Non-production: allow any localhost / 127.0.0.1 port (Vite may pick 5174, 5175…)
    'allowed_origins_patterns' => env('APP_ENV') === 'production' ? [] : ['#^http://(localhost|127\\.0\\.0\\.1)(:\\d+)?$#'],
    'allowed_headers' => ['*'],
    'exposed_headers' => ['Content-Disposition'],
    'max_age' => 3600,
    // API uses Bearer tokens (not cookies), so credentials are not required.
    'supports_credentials' => false,
];
