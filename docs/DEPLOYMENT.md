# Deploying Workforce360 on Hostinger

The recommended setup uses two subdomains on a Hostinger **Business / Cloud** plan (or a VPS). Both need SSH access and PHP 8.2+:

| Subdomain | Serves | Document root |
|---|---|---|
| `app.yourdomain.com` | React PWA (static files) | `domains/app.yourdomain.com/public_html` |
| `api.yourdomain.com` | Laravel API | `domains/api.yourdomain.com/public_html` → Laravel `public/` |

> HTTPS is mandatory. Browsers only allow GPS and PWA installation on secure origins. Enable the free SSL certificate for both subdomains in hPanel → **Security → SSL**.

## 1. Prepare hPanel
1. **Domains → Subdomains**: create `app` and `api`.
2. **Advanced → PHP Configuration**: select **PHP 8.2 or 8.3** for the `api` subdomain. Enable these extensions: `pdo_mysql`, `mbstring`, `openssl`, `fileinfo`, `gd`, `zip`, `bcmath`, `intl`.
3. **Databases → MySQL Databases**: create a database and user, and note the `u123456789_...` names.
4. **Advanced → SSH Access**: enable SSH and connect: `ssh -p 65002 u123456789@your-server-ip`.

## 2. Deploy the API
Upload the `backend/` folder **outside** the public web root, for example to `~/workforce360-api`. Use Git, SFTP or the File Manager (zip upload, then extract).

```bash
cd ~/workforce360-api
composer install --no-dev --optimize-autoloader
cp .env.production.example .env
nano .env                                   # fill DB_*, APP_URL, FRONTEND_URL, CORS_ALLOWED_ORIGINS, SUPER_ADMIN_*
php artisan key:generate
php artisan migrate --force
php artisan db:seed --class=CoreSeeder --force   # roles, plans, first super admin (no demo data)
php artisan storage:link
php artisan config:cache && php artisan route:cache && php artisan view:cache
chmod -R 775 storage bootstrap/cache
```

Point the `api` subdomain at Laravel's `public/` folder by replacing its `public_html` with a symlink:

```bash
cd ~/domains/api.yourdomain.com
rm -rf public_html
ln -s ~/workforce360-api/public public_html
```

> If symlinks are not allowed on your plan, copy the contents of `backend/public/` into `public_html/`. Then edit `public_html/index.php` so both `__DIR__.'/../...'` paths point to `__DIR__.'/../../../workforce360-api/...'`. Point `storage` at the real storage folder with a symlink, or use `php artisan storage:link` from inside the project.

Check the deployment: `https://api.yourdomain.com/api/v1/health` should return `{"status":"ok"}`.

## 3. Cron (scheduler)
Go to hPanel → **Advanced → Cron Jobs** and add a job that runs every minute:

```
/usr/bin/php /home/u123456789/workforce360-api/artisan schedule:run >> /dev/null 2>&1
```

This runs these tasks:
- `attendance:close-day` (00:30): auto-closes forgotten punch-outs and marks absences
- `subscriptions:expire` (01:00)
- `backup:database` (02:00): writes gzipped dumps to `storage/app/backups`, keeping 14
- Sanctum token pruning

Download the backups from time to time, or sync them off-server. Hostinger's own daily or weekly backups provide a second layer.

## 4. Build and deploy the frontend
Build on your computer:

```bash
cd frontend
echo "VITE_API_URL=https://api.yourdomain.com/api/v1" > .env.production
npm ci
npm run build          # outputs dist/ (includes .htaccess, service worker, manifest, icons)
```

Upload the **contents** of `frontend/dist/` into `domains/app.yourdomain.com/public_html/`. Make sure the hidden `.htaccess` file is included: it provides the SPA fallback, HTTPS redirect, security headers and caching rules.

Open `https://app.yourdomain.com` and sign in with `SUPER_ADMIN_EMAIL`. To install the app on Android, open it in Chrome and choose **Add to Home screen**. On iOS, use Safari → Share → **Add to Home Screen**.

## 5. Go-live checklist
- [ ] `APP_ENV=production`, `APP_DEBUG=false`, unique `APP_KEY`
- [ ] `CORS_ALLOWED_ORIGINS` contains only your frontend origin
- [ ] SSL active on both subdomains
- [ ] Cron job created; `php artisan schedule:list` shows the tasks
- [ ] Super admin password changed after first login
- [ ] `SEED_DEMO_DATA=false`; demo seeder **not** run
- [ ] First company created from **Super Admin → Companies → New company**, then its admin logs in and configures sites (with GPS coordinates), shifts, holidays and employees
- [ ] Test a punch from a phone at a real site

## Updating
```bash
cd ~/workforce360-api && git pull   # or upload changed files
composer install --no-dev --optimize-autoloader
php artisan migrate --force
php artisan config:cache && php artisan route:cache && php artisan view:cache
```
For the frontend, run `npm run build` and re-upload `dist/`. Installed PWAs update automatically on next launch (`registerType: autoUpdate`).

## Single-domain alternative
To serve everything from one domain (`yourdomain.com` for the app, `/api` for Laravel), deploy the frontend into `public_html/`. Then place Laravel's `public/` contents in `public_html/api-server/` and add this rewrite before the SPA fallback in `.htaccess`:

```
RewriteRule ^api/(.*)$ api-server/index.php [L,QSA]
```

Set `VITE_API_URL=/api/v1`. The two-subdomain setup is still recommended because it keeps the frontend and API cleanly separated.
