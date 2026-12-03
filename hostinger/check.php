<?php
/**
 * Workforce360 — server check for vp.abnexa.in
 * Upload to  public_html/vp/check.php , open  https://vp.abnexa.in/check.php?key=vp-check
 * It never prints passwords. DELETE this file when everything is green.
 */
if (($_GET['key'] ?? '') !== 'vp-check') { http_response_code(404); exit('Not found'); }
header('Content-Type: text/html; charset=utf-8');

$rows = [];
$ok = function (string $label, bool $pass, string $hint = '') use (&$rows) { $rows[] = [$pass, $label, $hint]; return $pass; };

// 1. PHP
$ok('PHP version is 8.2 or newer (now '.PHP_VERSION.')', version_compare(PHP_VERSION, '8.2.0', '>='), 'hPanel → Advanced → PHP Configuration → choose 8.2 or 8.3 for this domain.');
foreach (['pdo_mysql', 'mbstring', 'openssl', 'fileinfo', 'gd', 'zip', 'xml', 'curl', 'bcmath', 'ctype', 'tokenizer', 'json'] as $ext) {
    $ok("PHP extension: $ext", extension_loaded($ext), "Tick '$ext' in hPanel → PHP Configuration → Extensions.");
}

// 2. Backend folder
$backend = null; $dir = __DIR__;
for ($i = 0; $i < 5 && !$backend; $i++) {
    foreach (['vp-backend', 'vp-api'] as $n) { if (is_file("$dir/$n/vendor/autoload.php")) { $backend = "$dir/$n"; break; } }
    $dir = dirname($dir);
}
$ok('Backend folder "vp-backend" found (with vendor/)', (bool) $backend, 'Extract workforce360-backend.zip in your HOME folder (next to public_html, not inside it). The folder must be named vp-backend.');
$envOk = false; $env = [];
if ($backend) {
    $envFile = "$backend/.env";
    $envOk = $ok('.env file exists inside vp-backend', is_file($envFile), 'Rename env-production.txt to .env (File Manager → show hidden files).');
    if ($envOk) {
        foreach (file($envFile, FILE_IGNORE_NEW_LINES) as $line) {
            if (preg_match('/^\s*([A-Z0-9_]+)\s*=\s*(.*)$/', $line, $m)) { $env[$m[1]] = trim($m[2]); }
        }
        $ok('APP_KEY is set', str_starts_with($env['APP_KEY'] ?? '', 'base64:') && strlen($env['APP_KEY']) > 20, 'Use the .env from the zip — it already has a key.');
        $ok('APP_ENV=production and APP_DEBUG=false', ($env['APP_ENV'] ?? '') === 'production' && ($env['APP_DEBUG'] ?? '') === 'false');
        $ok('APP_URL is https://vp.abnexa.in', ($env['APP_URL'] ?? '') === 'https://vp.abnexa.in', 'Set APP_URL=https://vp.abnexa.in');
        foreach (['DB_DATABASE', 'DB_USERNAME', 'DB_PASSWORD'] as $k) {
            $ok("$k is filled in (not CHANGE_ME)", ($env[$k] ?? '') !== '' && !str_contains($env[$k], 'CHANGE_ME'), "Edit the $k line in .env with the value from hPanel → Databases.");
        }
        $pw = $env['DB_PASSWORD'] ?? '';
        $quoted = (strlen($pw) > 1 && $pw[0] === '"' && substr($pw, -1) === '"');
        $ok('DB_PASSWORD has no unquoted special characters', $quoted || !preg_match('/[\s#"\'\\\\$&;()<>|`!*?]/', $pw),
            'Your password contains special characters. Wrap it in double quotes in .env, e.g.  DB_PASSWORD="my#pass$word"');
        // 3. Database
        try {
            $pass = $quoted ? substr($pw, 1, -1) : $pw;
            $pdo = new PDO('mysql:host='.($env['DB_HOST'] ?? 'localhost').';port='.($env['DB_PORT'] ?? '3306').';dbname='.($env['DB_DATABASE'] ?? ''), trim($env['DB_USERNAME'] ?? '', '"'), $pass, [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION, PDO::ATTR_TIMEOUT => 6]);
            $ok('Database connection works', true);
            $tables = $pdo->query('SHOW TABLES')->fetchAll(PDO::FETCH_COLUMN);
            $ok('Tables imported ('.count($tables).' found, 35 expected)', count($tables) >= 35, 'phpMyAdmin → select this database → Import → database.sql.');
            if (in_array('users', $tables, true)) {
                $n = (int) $pdo->query('SELECT COUNT(*) FROM users')->fetchColumn();
                $ok("Admin user exists ($n user row(s))", $n >= 1, 'Re-import database.sql into an EMPTY database.');
            }
            foreach (['whatsapp_messages', 'payrolls', 'attendance', 'sessions', 'personal_access_tokens'] as $t) { $ok("Table: $t", in_array($t, $tables, true)); }
        } catch (Throwable $e) {
            $msg = preg_replace('/(password|pwd)=[^ ;]+/i', '$1=***', $e->getMessage());
            $ok('Database connection works', false, 'Error: '.substr($msg, 0, 220).'  → check DB name, user and password in .env (hPanel → Databases shows the exact names; they start with u848097686_).');
        }
        // 4. Writable folders
        foreach (['storage', 'storage/logs', 'storage/framework/cache', 'storage/framework/sessions', 'storage/framework/views', 'bootstrap/cache'] as $p) {
            $ok("Writable: vp-backend/$p", is_dir("$backend/$p") && is_writable("$backend/$p"), 'File Manager → right-click the folder → Permissions → 775 (apply to subfolders).');
        }
    }
}
$ok('Web folder allows uploads (public_html/vp writable)', is_writable(__DIR__), 'Permissions 755 on public_html/vp (needed for logos/receipts).');
$ok('.htaccess present in this folder', is_file(__DIR__.'/.htaccess'), 'It is a hidden file. Show hidden files and re-extract the frontend zip.');
$ok('index.php present in this folder', is_file(__DIR__.'/index.php'), 'It comes inside workforce360-frontend.zip.');

// 5. Last error from the Laravel log (no secrets)
$last = null;
if ($backend && is_dir("$backend/storage/logs")) {
    $logs = glob("$backend/storage/logs/laravel*.log") ?: [];
    rsort($logs);
    if ($logs) {
        $lines = array_slice(file($logs[0], FILE_IGNORE_NEW_LINES), -400);
        foreach (array_reverse($lines) as $l) { if (preg_match('/^\[[\d\- :]+\]\s+\w+\.(ERROR|CRITICAL):\s*(.*)$/', $l, $m)) { $last = substr($l, 0, 500); break; } }
    }
}
$bad = count(array_filter($rows, fn ($r) => !$r[0]));
?>
<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Workforce360 server check</title>
<style>body{font:15px/1.5 system-ui,sans-serif;max-width:760px;margin:24px auto;padding:0 16px;color:#0f172a}h1{font-size:20px}
.r{display:flex;gap:10px;padding:8px 0;border-bottom:1px solid #e2e8f0}.i{width:22px}.h{color:#b45309;font-size:13px;margin-top:2px}
.s{padding:12px 14px;border-radius:10px;margin:14px 0;font-weight:600}.g{background:#dcfce7;color:#166534}.b{background:#fee2e2;color:#991b1b}
code{background:#f1f5f9;padding:2px 5px;border-radius:4px;word-break:break-all}</style>
<h1>Workforce360 — server check</h1>
<div class="s <?= $bad ? 'b' : 'g' ?>"><?= $bad ? "$bad problem(s) found — fix the ❌ lines below, then refresh." : 'Everything is OK ✅ — now delete check.php from the server.' ?></div>
<?php foreach ($rows as [$pass, $label, $hint]): ?>
<div class="r"><div class="i"><?= $pass ? '✅' : '❌' ?></div><div><?= htmlspecialchars($label) ?><?php if (!$pass && $hint): ?><div class="h"><?= htmlspecialchars($hint) ?></div><?php endif; ?></div></div>
<?php endforeach; ?>
<?php if ($last): ?><h1 style="margin-top:22px">Last error in the Laravel log</h1><p><code><?= htmlspecialchars($last) ?></code></p><?php endif; ?>
