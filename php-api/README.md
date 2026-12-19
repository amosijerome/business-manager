# Smart Retail Risk API

Laravel 12 API for the React retail decision-support application. It connects to the existing MySQL schema and does not create, truncate, or delete shop records.

## Setup

1. Copy `.env.example` to `.env`.
2. Set `APP_KEY`, `DB_HOST`, `DB_DATABASE`, `DB_USERNAME`, `DB_PASSWORD`, and `FRONTEND_URL`.
3. Ensure PHP 8.2+ has `pdo_mysql` enabled and the existing MySQL retail schema is available.
4. Run `composer install` and `php artisan migrate`. Migrations add API-token and risk-history tables and update selected retail cost-history fields; test them against a safe schema copy before production.
5. Start the API with `php -d extension=pdo_mysql artisan serve --host 127.0.0.1 --port 5001`.

The root `npm run dev` command starts the API and React frontend together. API tests use an in-memory SQLite database and do not require production credentials.

## Production preflight

Configure production secrets outside the repository, using `.env.production.example` only as a variable checklist. Before serving traffic, run:

```bash
php artisan config:cache
php artisan app:production-preflight
```

The preflight fails unless the app is in production with debug disabled, a non-placeholder app key, HTTPS public URLs and CORS origins, MySQL credentials, a real mail transport, and HTTPS-only session cookies. It reports configuration status without printing secret values. It does not deploy the application, validate live provider credentials, or replace staging tests and a backup/restore exercise.

### Local SQLite demo

For a local UI demo without MySQL, set `APP_ENV=local`, `DB_CONNECTION=sqlite`, and `DB_DATABASE` to an absolute path to a new SQLite file. Create the empty file, then run:

```powershell
New-Item -ItemType File database\database.sqlite
php artisan migrate
php artisan retail:demo-setup
```

The demo command refuses to run outside the local environment or on a non-SQLite database. It creates only the tables needed for demo authentication, the risk dashboard, and read-only inventory screens; it does not create or alter MySQL shop data. Demo credentials are `admin@demo.com` / `Password123!`. The demo database contains no real business records and is not a production setup.

## API

- `POST /api/auth/login`, `/api/auth/refresh`, `/api/auth/logout`, `GET /api/auth/me`
- `GET /api/products`, `POST /api/products`, `PUT /api/products/{id}`, `DELETE /api/products/{id}`, `POST /api/products/import`
- `GET /api/categories`, `GET /api/customers`
- `GET /api/inventory`, `GET /api/inventory/low-stock`, `POST /api/products/{id}/stock`
- `GET /api/sales`, `GET /api/sales/catalog`, `POST /api/sales`
- `GET /api/reports/risk-assessment?days=7|30|90`

Retail decisions are advisory. Profit and stock values use current product cost, not historical FIFO or weighted-average costing.
