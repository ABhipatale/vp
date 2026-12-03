<?php

/**
 * Laravel entry point for the shared-hosting layout:
 *
 *   ~/public_html/vp/          ← web root of vp.abnexa.in  (frontend files + THIS file + .htaccess)
 *   ~/vp-backend/              ← Laravel application (outside the web root, never downloadable)
 *
 * Requests to /api/* are routed here by .htaccess; everything else is the React app.
 */

use Illuminate\Http\Request;

define('LARAVEL_START', microtime(true));

// Find the backend folder: look for "vp-backend" next to / above the web root (up to 5 levels).
$backend = null;
$dir = __DIR__;
for ($i = 0; $i < 5 && $backend === null; $i++) {
    foreach (['vp-backend', 'vp-api'] as $name) {
        if (is_file($dir.'/'.$name.'/vendor/autoload.php')) {
            $backend = $dir.'/'.$name;
            break;
        }
    }
    $dir = dirname($dir);
}
if ($backend === null) {
    http_response_code(500);
    header('Content-Type: application/json');
    exit(json_encode(['message' => 'Backend folder "vp-backend" not found. Upload and extract workforce360-backend.zip next to public_html.']));
}

// Uploaded files (logos, receipts) are stored inside the web root's /storage folder so Apache serves them directly.
$_ENV['PUBLIC_DISK_ROOT'] = $_SERVER['PUBLIC_DISK_ROOT'] = __DIR__.'/storage';
putenv('PUBLIC_DISK_ROOT='.__DIR__.'/storage');

if (file_exists($maintenance = $backend.'/storage/framework/maintenance.php')) {
    require $maintenance;
}

require $backend.'/vendor/autoload.php';

/** @var \Illuminate\Foundation\Application $app */
$app = require_once $backend.'/bootstrap/app.php';
$app->usePublicPath(__DIR__);

$app->handleRequest(Request::capture());
