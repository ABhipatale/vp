# Deploy Workforce360 on Hostinger — `vp.abnexa.in`

You will upload **2 zip files** and import **1 SQL file**. No command line needed.

| File | Goes to | What it is |
|---|---|---|
| `workforce360-frontend.zip` | `public_html/vp/` | The app (what users open) + routing rules |
| `workforce360-backend.zip` | your home folder → becomes `vp-backend/` | The server code (kept **outside** public_html, so it can't be downloaded) |
| `database.sql` | phpMyAdmin → Import | Empty tables + your first Super Admin |
| `CREDENTIALS.txt` | stays on your computer | First login. **Don't upload.** |

Final layout on the server:

```
/home/u848097686/
├── public_html/
│   └── vp/                    ← web root of vp.abnexa.in
│       ├── index.html, assets/, sw.js, manifest…   (the app)
│       ├── index.php          (sends /api/* to Laravel)
│       └── .htaccess          (hidden file — routing + security)
└── vp-backend/                ← Laravel (NOT inside public_html)
    ├── app/, vendor/, …
    └── .env                   ← you create this in step 4
```

---

## Step 1 — Check the subdomain (hPanel)
1. **Websites → abnexa.in → Domains/Subdomains**: `vp.abnexa.in` exists with folder `public_html/vp` ✅ (you already have it).
2. **Security → SSL**: make sure the SSL certificate is **active** for `vp.abnexa.in`. HTTPS is required for GPS and for installing the PWA.
3. **Advanced → PHP Configuration**: choose **PHP 8.2 or 8.3** (not 7.x / 8.1). Make sure these extensions are ticked: `pdo_mysql`, `mbstring`, `openssl`, `fileinfo`, `gd`, `zip`, `xml`, `curl`, `bcmath`, `intl`.

## Step 2 — Create the database (hPanel → Databases → MySQL Databases)
Create a database + user. Write down the three values (Hostinger adds the `u848097686_` prefix):
- Database name, e.g. `u848097686_vp`
- Username, e.g. `u848097686_vp`
- Password (choose a strong one)

## Step 3 — Import the tables
hPanel → **Databases → phpMyAdmin** → click your database → **Import** → choose `database.sql` → **Go**.
You should see ~35 tables (users, companies, employees, attendance, payrolls …).

## Step 4 — Upload the backend
1. **File Manager** → open your **home folder** (the one that contains `public_html`, not inside it).
2. Upload `workforce360-backend.zip` → right-click → **Extract** → you get the folder **`vp-backend`**. Delete the zip afterwards.
3. Open `vp-backend`, find **`env-production.txt`** → rename it to **`.env`**.
4. Edit `.env` and replace only these lines with your values from Step 2:
   ```
   DB_DATABASE=u848097686_vp
   DB_USERNAME=u848097686_vp
   DB_PASSWORD=your-password
   ```
   (Everything else is already set for `https://vp.abnexa.in`, including the security key.)
5. Right-click folders **`vp-backend/storage`** and **`vp-backend/bootstrap/cache`** → **Permissions** → `775` (tick "apply to subfolders").

## Step 5 — Upload the app
1. File Manager → `public_html/vp` → delete `default.php`.
2. Upload `workforce360-frontend.zip` → **Extract** here → delete the zip.
3. Click the ⚙ **Settings → show hidden files** and check that **`.htaccess`** is there. (It must be; without it the app and API won't route.)

## Step 6 — Open it
Go to **https://vp.abnexa.in** → sign in with the email/password in `CREDENTIALS.txt` → open the profile menu → **Account & security** → change the password.

Quick checks:
- `https://vp.abnexa.in/up` → shows OK
- `https://vp.abnexa.in/api/v1/health` → `{"status":"ok",…}`

## Step 7 — Daily jobs (Cron) — important
These close forgotten punch-outs, mark absences and expire trials.
hPanel → **Advanced → Cron Jobs** → create one running **every minute**:
```
/usr/bin/php /home/u848097686/vp-backend/artisan schedule:run >> /dev/null 2>&1
```
(If your home folder path differs, use the path shown in File Manager.)

## Step 8 — Start using it
1. As Super Admin: **Companies → New company** (choose a plan and create the company admin).
2. Sign in as the company admin → add **Sites** (set the map location), **Employees** (daily हजेरी rate, assign a site), then workers can punch in from their phones.
3. Super Admin → **Settings → Branding**: upload your logo and app name.

---

## Install as an app (PWA) — no app store
Share this with your team. It must be opened at `https://vp.abnexa.in`.
- **Android (Chrome):** open the site → tap **Install app** in the banner (or ⋮ menu → *Install app / Add to Home screen*).
- **iPhone (Safari only):** open the site → **Share** button → **Add to Home Screen** → Add.
- **Computer (Chrome/Edge):** install icon in the address bar.

It then opens full-screen like a normal app, remembers the login and shows the last loaded data when the network is weak. (Punching in/out always needs internet, because the server records the time.)

## Troubleshooting
| Problem | Fix |
|---|---|
| White page / "Backend folder not found" | Folder must be named exactly **`vp-backend`** and sit next to `public_html` (not inside it). |
| `/api/...` shows 404 or the login page | `.htaccess` is missing in `public_html/vp` (hidden file). Re-extract the frontend zip with hidden files shown. |
| HTTP 500 / "Server Error" | Check `.env` DB lines, PHP version 8.2+, and permissions 775 on `storage` and `bootstrap/cache`. Look at `vp-backend/storage/logs/laravel-*.log`. |
| "Cannot reach the server" in the app | Open `https://vp.abnexa.in/api/v1/health`. If it fails, see the two rows above. |
| Login says wrong password | Use the exact password from `CREDENTIALS.txt` (copy-paste). |
| Logo upload fails | Make sure `public_html/vp` is writable (755) — the app creates `public_html/vp/storage/` for logos & receipts. |
| No GPS / can't install app | The page must be **HTTPS** (Step 1.2). |

## Updating later
1. On your computer run `./hostinger/build.sh` (it rebuilds both zips).
2. Upload the new **frontend zip** over `public_html/vp` (extract, overwrite).
3. Upload the new **backend zip**, extract over `vp-backend` — **keep your `.env`** (the zip doesn't contain one).
4. **Don't import `database.sql` again** — that would erase your data. If an update changes the database, you'll receive a small SQL patch to import instead.

## Backups & safety
- hPanel → **Backups** keeps automatic copies; also use phpMyAdmin → **Export** regularly.
- `.env` and all code live outside the public folder; uploaded files can't run PHP; passwords are hashed; every company's data is isolated.
