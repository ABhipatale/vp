#!/usr/bin/env bash
# Builds the Hostinger deployment package for vp.abnexa.in
#   ./hostinger/build.sh
# Output (in this folder):
#   workforce360-frontend.zip   → extract into  public_html/vp/
#   workforce360-backend.zip    → extract into  ~/vp-backend/   (outside public_html)
#   database.sql                → import in phpMyAdmin
#   CREDENTIALS.txt             → first Super Admin login (keep private)
set -euo pipefail

# Usage:  ./hostinger/build.sh            full package (frontend + backend + database + new admin password)
#         ./hostinger/build.sh frontend   ONLY the frontend zip — safe for updates (keeps your data, password and .env)
MODE="${1:-all}"

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
OUT="$ROOT/hostinger"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT
DOMAIN="vp.abnexa.in"
SUPER_EMAIL="${SUPER_EMAIL:-owner@abnexa.in}"
MYSQL_BIN="${MYSQL_BIN:-mysql}"; MYSQLDUMP_BIN="${MYSQLDUMP_BIN:-mysqldump}"; MYSQL_USER="${MYSQL_USER:-root}"

step() { printf '\n\033[1;34m▶ %s\033[0m\n' "$1"; }

# ───────────────────────── 1. Frontend ─────────────────────────
step "Building frontend (same-origin API: /api/v1)"
( cd "$ROOT/frontend" && VITE_API_URL=/api/v1 npx vite build >/dev/null )
mkdir -p "$TMP/fe"
cp -R "$ROOT/frontend/dist/." "$TMP/fe/"
cp "$OUT/templates/index.php" "$TMP/fe/index.php"
cp "$OUT/templates/htaccess.txt" "$TMP/fe/.htaccess"
cp "$OUT/check.php" "$TMP/fe/check.php"   # server self-check; delete from the server once everything is green
rm -f "$OUT/workforce360-frontend.zip"
( cd "$TMP/fe" && zip -qr "$OUT/workforce360-frontend.zip" . -x '.DS_Store' )

if [ "$MODE" = "frontend" ]; then
  step "Done (frontend only)"
  ls -lh "$OUT/workforce360-frontend.zip" | awk '{print "  " $5 "  " $9}'
  echo "  Upload and extract it into public_html/vp (overwrite). Nothing else changes."
  exit 0
fi

# ───────────────────────── 2. Backend ─────────────────────────
step "Preparing backend (production libraries only)"
mkdir -p "$TMP/vp-backend"
rsync -a \
  --exclude='.env' --exclude='.env.*' --exclude='vendor' --exclude='node_modules' --exclude='tests' \
  --exclude='public' --exclude='package.json' --exclude='vite.config.js' --exclude='README.md' --exclude='phpunit.xml' --exclude='.git*' --exclude='*.log' --exclude='.phpunit*' \
  --exclude='storage/logs/*' --exclude='storage/framework/cache/data/*' --exclude='storage/framework/sessions/*' \
  --exclude='storage/framework/views/*' --exclude='storage/app/backups/*' --exclude='storage/app/public/*' \
  --exclude='bootstrap/cache/*.php' --exclude='database/*.sqlite' \
  "$ROOT/backend/" "$TMP/vp-backend/"
mkdir -p "$TMP/vp-backend/storage/"{logs,app/public,app/private,framework/{cache/data,sessions,views}} "$TMP/vp-backend/bootstrap/cache"
touch "$TMP/vp-backend/storage/logs/.gitkeep" "$TMP/vp-backend/bootstrap/cache/.gitkeep"
( cd "$TMP/vp-backend" && composer install --no-dev --optimize-autoloader --no-interaction --no-progress --quiet )

APP_KEY="base64:$(php -r 'echo base64_encode(random_bytes(32));')"
sed -e "s#__APP_KEY__#${APP_KEY}#" -e "s#__SUPER_EMAIL__#${SUPER_EMAIL}#" "$OUT/templates/env.production.txt" > "$TMP/vp-backend/env-production.txt"
rm -f "$OUT/workforce360-backend.zip"
( cd "$TMP" && zip -qr "$OUT/workforce360-backend.zip" vp-backend -x '*.DS_Store' )

# ───────────────────────── 3. Database ─────────────────────────
step "Exporting a clean database (tables + first Super Admin)"
SUPER_PASS="Wf360-$(python3 -c 'import secrets,string; print("".join(secrets.choice(string.ascii_letters+string.digits) for _ in range(12)))')"
DBNAME="w360_pkg_export"
"$MYSQL_BIN" -u"$MYSQL_USER" -e "DROP DATABASE IF EXISTS $DBNAME; CREATE DATABASE $DBNAME CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;"
( cd "$ROOT/backend" && \
  DB_DATABASE="$DBNAME" APP_ENV=production SEED_DEMO_DATA=false SUPER_ADMIN_EMAIL="$SUPER_EMAIL" SUPER_ADMIN_PASSWORD="$SUPER_PASS" \
  php artisan migrate --force >/dev/null && \
  DB_DATABASE="$DBNAME" APP_ENV=production SEED_DEMO_DATA=false SUPER_ADMIN_EMAIL="$SUPER_EMAIL" SUPER_ADMIN_PASSWORD="$SUPER_PASS" \
  php artisan db:seed --force >/dev/null )
"$MYSQLDUMP_BIN" -u"$MYSQL_USER" --no-tablespaces --skip-comments --skip-triggers "$DBNAME" | sed -e '/^\/\*M!/d' > "$OUT/database.sql"
"$MYSQL_BIN" -u"$MYSQL_USER" -e "DROP DATABASE $DBNAME;"

cat > "$OUT/CREDENTIALS.txt" <<CRED
Workforce360 — first Super Admin login   (generated $(date '+%Y-%m-%d %H:%M'))
URL      : https://$DOMAIN
Email    : $SUPER_EMAIL
Password : $SUPER_PASS

Sign in, then change the password from the profile menu → Account & security.
Keep this file private. Do not upload it to the server.
CRED
chmod 600 "$OUT/CREDENTIALS.txt"

step "Done"
ls -lh "$OUT"/*.zip "$OUT/database.sql" | awk '{print "  " $5 "  " $9}'
