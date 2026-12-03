# Workforce360

Multi-company workforce SaaS: GPS/geofenced attendance, payroll with advance recovery, and site-wise profit & loss. Installable as a PWA.

| Layer | Stack |
|---|---|
| Frontend | React 19 + Vite, Tailwind CSS, shadcn-style components on Radix UI, Lucide, Recharts, Leaflet, PWA (Workbox) |
| Backend | Laravel 12 REST API, Sanctum bearer tokens, MySQL/MariaDB |
| Exports | Excel (maatwebsite/excel), PDF (dompdf) |

```
attendence/
├── backend/                 Laravel 12 API
│   ├── app/Http/Controllers/Api/{Platform,Company,Employee}/   role-scoped controllers
│   ├── app/Http/Middleware/  EnsureTenant (tenant + suspension), EnsureRole
│   ├── app/Models/Concerns/BelongsToCompany.php   tenant global scope
│   ├── app/Services/        AttendanceService, PayrollService, SiteFinanceService, Geo, AuditLogger, Notifier
│   ├── app/Console/Commands/ attendance:close-day, subscriptions:expire, backup:database
│   ├── database/migrations   normalized schema (FKs + indexes)
│   ├── database/seeders      CoreSeeder (roles, plans, super admin) + DemoSeeder
│   └── tests/Feature/WorkforceTest.php
├── frontend/                React PWA
│   └── src/{components/ui, components/layout, components/charts, components/map, pages/{platform,company,employee}, lib, hooks, context}
└── docs/DEPLOYMENT.md       Hostinger deployment guide
```

## Local setup

Requirements: PHP 8.2+, Composer, Node 20+, MySQL 8 / MariaDB 10.4+.

```bash
# Backend
cd backend
cp .env.example .env            # set DB_* credentials
composer install
php artisan key:generate
php artisan migrate --seed      # CoreSeeder + DemoSeeder (non-production only)
php artisan storage:link
php artisan serve --port=8010

# Frontend (new terminal)
cd frontend
cp .env.example .env            # VITE_API_URL=http://localhost:8010/api/v1
npm install
npm run dev                     # http://localhost:5173
```

Run the backend tests (they use a separate `workforce360_test` database):

```bash
cd backend && php artisan test
```

### Demo accounts (seeded, development only)

| Role | Email | Password |
|---|---|---|
| Super Admin | superadmin@workforce360.test | Admin@12345 |
| Company Admin (Abnexa Constructions) | admin@abnexa.test | Admin@12345 |
| Company Admin (Skyline Facility) | admin@skyline.test | Admin@12345 |
| Employee (Abnexa) | employee@abnexa.test | Employee@123 |
| Suspended company admin (blocked) | admin@metroinfra.test | Admin@12345 |

The demo seeder creates about 75 days of attendance, expenses, client payments, advances and finalized payrolls. It does this through the same services the app uses, so every figure on the dashboards comes from the database.

## Architecture

### Multi-tenancy
- Every tenant table has `company_id`. Models use the `BelongsToCompany` trait.
- The trait adds a global scope (`where company_id = <tenant>`). On create, it **overwrites** `company_id` with the current tenant, so a client cannot spoof it.
- The `tenant` middleware binds the tenant from the authenticated user. It is registered to run **before route-model binding**, so `/employees/{id}` for another company returns 404.
- Validation rules that reference other records (`site_id`, `employee_id`, and so on) are always scoped with `Rule::exists(...)->where('company_id', ...)`.
- Super Admin routes (`/api/v1/platform/*`) run without a tenant scope. Company routes (`/company/*`) and employee routes (`/me/*`) are tenant-scoped and role-gated.
- Suspending a company immediately revokes all of its tokens and blocks login.

### Attendance rules
- Punch time is always the **server clock** in the company timezone. The client sends only coordinates and GPS accuracy.
- Location is validated on the server:
  - Haversine distance to the assigned site.
  - Geofence radius, plus a tolerance equal to the reported GPS accuracy, capped at 50 m.
  - Fixes with poor accuracy are rejected (`max_gps_accuracy_m`).
- `geofence_mode`:
  - `flag` (default): an outside punch is accepted as **pending approval** and admins are notified.
  - `strict`: an outside punch is rejected.
- Duplicate punches are prevented by a unique `(employee_id, date)` key and a row lock inside a transaction.
- On punch-out (or a manual edit, correction or auto-close), these are derived from the punch times:
  - worked minutes, late minutes, early-leave minutes and overtime
  - status (`present`, `late`, `overtime`, `half_day`, `absent`)
  - day fraction and **labour cost**
- `attendance:close-day` runs nightly. It:
  - auto-closes forgotten punch-outs at shift end and flags them for review;
  - creates `absent`, `on_leave` and `holiday` rows for the previous day.
- Every punch, edit, approval and correction is written to `audit_logs`. Each GPS fix is stored in `attendance_locations`.

### Payroll and advances (no double counting)
- **Earnings** = per-day rate × (full days + 0.5 × half days + paid leave + paid holidays) + overtime hours × OT rate.
  - The OT rate is the explicit rate if one is set; otherwise it is the per-day rate ÷ shift hours × `overtime_multiplier`.
  - Monthly salaries use `monthly ÷ working_days_per_month` as the day rate and are capped at the monthly salary.
- **Advances** are salary pre-payments, not expenses.
  - At payroll time, outstanding advances **given on or before the period end** are deducted, capped by `max_advance_deduction_percent`.
  - Finalizing a payroll records the recoveries FIFO in `advance_recoveries`.
  - Reopening an unpaid payroll reverses them.
- **Site P&L** counts labour only once, from the `labour_cost` of approved attendance. Advances and salary payments are cash-flow items and never appear as site expenses.

### Site profit and loss
`Revenue (client payments) − [Labour (attendance) + Material + Transport + Equipment + Subcontractor + Other]`, with margin, budget used and outstanding receivable (contract value − received). Available by day, week, month or custom range, plus employee-wise labour cost.

### Security
- Sanctum bearer tokens expire after 30 days. Changing the password revokes all other sessions.
- Role middleware and tenant middleware are applied on every protected route.
- Rate limits: login (5/min per email + IP), punches (6/min), location pings (4/min), API (120/min).
- Passwords are hashed with bcrypt and must contain letters and numbers (min. 8 characters).
- Uploads are whitelisted by MIME type and size, and stored under random names on the `public` disk.
- CSRF does not apply: the API uses bearer tokens, not cookies (`supports_credentials=false`), and CORS is restricted to `CORS_ALLOWED_ORIGINS`.
- Secrets live only in `.env`; nothing is hardcoded.
- `backup:database` takes a nightly gzipped `mysqldump` and keeps the last 14 copies.

### PWA and offline
- The app shell is precached.
- `GET` API responses use NetworkFirst with a cache fallback, so dashboards and history stay readable offline.
- Map tiles and fonts are cached.
- Punches **require connectivity on purpose**, because the server timestamp is the source of truth. The UI explains this when the device is offline.
- Optional periodic location pings during an active shift require employee consent and only run while the app is open (browser and battery limits apply).

## API overview

All routes are under `/api/v1`. See `backend/routes/api.php` for the full list (109 routes).

- `POST auth/login`, `GET auth/me`, `POST auth/profile`, `PUT auth/password`, `GET notifications`
- `platform/*`: dashboard, companies (CRUD + status), plans, subscriptions, audit-logs, settings
- `company/*`:
  - dashboard, employees (+salary/account/assign/statement), sites (+assign/finance)
  - projects, shifts, holidays
  - attendance (+live, locations, review, bulk-review), corrections, leaves
  - payroll (generate, finalize, reopen, pay), advances, expenses, client-payments
  - `reports/{attendance|payroll|sites|performance|financial|advances}?export=xlsx|pdf`
  - settings, admins, audit-logs
- `me/*`: dashboard, punch-in, punch-out, location-ping, consent, attendance, payslips, advances, profile, leaves, corrections

Deployment: see [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).
