# StagePass

StagePass is split into two independent applications:

- `Frontend/` — Next.js customer, admin, and staff interfaces, served on port 3000.
- `Backend/` — Express REST API and MySQL access, served on port 5000.

The frontend talks to the backend under `/api`. Database credentials belong
only in `Backend/.env`; never put them in frontend environment variables.

## Requirements

- Node.js 22.12 or newer and npm
- MySQL

## Configure MySQL

1. Create a MySQL database and user for StagePass.
2. Copy `Backend/.env.example` to `Backend/.env` and set the local connection
   values.
3. For a fresh database, apply the current schema snapshot:

   ```sh
   mysql --host=127.0.0.1 --user=stagepass_app -p stagepass < Backend/database/schema.sql
   ```

   For an existing database at the original users-table baseline, use
   `cd Backend && npm run db:migrate` instead. Do not apply both paths to the
   same database. Optional sample event data is in
   `Backend/database/seeds/002_sample_events.sql`; rerunning it leaves existing
   venue, event, and ticket-category records unchanged. On the schema-snapshot
   path, run `Backend/database/seeds/003_numbered_seats.sql` after the sample
   event seed to mark the explicitly seated categories and create their seats.
   Migration 009 performs the same setup for existing categories whose
   descriptions identify them as seated; other categories default to standing.
   To add three more example events without altering existing records, run
   `Backend/database/seeds/004_additional_events.sql` after applying the schema
   snapshot, or after migrations (including 009) on an existing database. The
   seed can be rerun safely.

## Run the applications

In one terminal:

```sh
cd Backend
npm install
npm run dev
```

In another terminal:

```sh
cd Frontend
copy .env.example .env.local
npm install
npm run dev
```

Open `http://localhost:3000`. The API health check is at
`http://localhost:5000/api/health` and also checks the MySQL connection.

The backend provides customer registration/login/logout/session lookup,
published event search and details, customer order history, transactional
order reservations, Midtrans Snap payment initialization/webhooks, ticket
issuance with seat allocation on successful payment, manual refund
requests/review, and staff check-in. Staff and admins use `/staff/scanner`;
the scanner accepts the ticket-code QR or manual ticket code and records
check-in server-side. The QR contains only the ticket code.
The total ticket limit per order is configured by `MAX_TICKETS_PER_ORDER`
(default `6`, allowed range `1`-`50`). The per-category limit is the
`ticket_categories.max_per_order` value; backend reservation checks and both
ticket-selection screens use these limits.
For local development demos without Midtrans, set `DEV_SIMULATE_PAYMENT=true`
in `Backend/.env`. This enables the clearly labeled “Simulasi bayar (dev)”
button and a local-only payment endpoint that uses the normal transactional
ticket issuance and seat allocation path. It is disabled by default and
automatically unavailable when `NODE_ENV=production`; never enable it in
production.
Public registration always creates a CUSTOMER; development ADMIN and STAFF
accounts can be seeded from credentials in `Backend/.env`. Newsletter, VIP
registration, countdown promotions, and discount campaigns do not currently
have backend integrations; the homepage identifies these as unavailable rather
than presenting them as active.

## Checks

- Frontend: `cd Frontend && npm run lint`, `npx tsc --noEmit`, and `npm run build`
- Backend: `cd Backend && npm run check && npm test && npm run db:check`

For frontend production builds, configure `NEXT_PUBLIC_API_BASE_URL` with the
HTTPS API URL first; a production build intentionally fails if it is missing or
uses HTTP.

The MySQL-backed integration test is intentionally skipped unless
`STAGEPASS_TEST_DATABASE=1` and `MYSQL_DATABASE` ends with `_test`. Use a
dedicated disposable test database, apply the migrations, and configure
Midtrans sandbox credentials to run the order rollback, duplicate-submit, and
duplicate-webhook scenarios. Never point integration tests at production.

## Production deployment: Vercel + Railway

Use separate Vercel and Railway services, with a Railway MySQL database. Prefer
custom domains on the same parent domain (for example `www.example.com` and
`api.example.com`) so the session cookie can remain `SameSite=Lax`. The
frontend and API must use HTTPS in production.

1. **Create and back up the database.** Provision Railway MySQL, restrict
   database access to the backend service, and keep the provider's recovery
   snapshots enabled. Before schema changes, take a database backup using the
   commands below.
2. **Configure the Railway backend service.** Set its root directory to
   `Backend/` and start command to `npm start`. Configure `NODE_ENV=production`,
   `MYSQL_HOST`, `MYSQL_PORT`, `MYSQL_USER`, `MYSQL_PASSWORD`,
   `MYSQL_DATABASE`, `FRONTEND_ORIGIN` (the exact public Vercel/custom-domain
   origin), `TRUST_PROXY_HOPS` (the verified Railway proxy hop count),
   `SESSION_COOKIE_SECURE=true`, `SESSION_COOKIE_SAME_SITE=lax`,
   `AUTH_RATE_LIMIT_SECRET` (random, at least 32 bytes), and the session,
   rate-limit, and reservation settings in `Backend/.env.example`.
   Use the same `AUTH_RATE_LIMIT_SECRET` on every backend replica.
   Generate the rate-limit secret with
   `node -e "console.log(require('node:crypto').randomBytes(48).toString('base64url'))"`.
   Set Midtrans credentials from the provider dashboard using Railway's secret
   variables; start with sandbox credentials and `MIDTRANS_IS_PRODUCTION=false`.
   Never set development account credentials or copy `.env` into the repository.
3. **Apply migrations once.** Run `npm run db:migrate` from the backend service
   environment against the production database before directing traffic to the
   new backend version. Do not run migration commands concurrently from
   multiple replicas. For a fresh database, either apply `database/schema.sql`
   or the migrations, not both.
4. **Configure the Vercel frontend.** Set the Vercel root directory to
   `Frontend/`, then set `NEXT_PUBLIC_API_BASE_URL` to
   `https://api.example.com/api` (replace with the real API domain). This value
   is public configuration, not a secret. Deploy and confirm that the frontend
   calls the production API rather than localhost.
5. **Verify production settings.** Add the exact Vercel/custom-domain origin to
   Railway's `FRONTEND_ORIGIN`; verify `TRUST_PROXY_HOPS` against Railway's
   actual proxy chain; confirm the API response at
   `https://api.example.com/api/health` reports database connectivity. Configure
   the Midtrans notification URL as
   `https://api.example.com/api/orders/payments/webhooks/midtrans`. Test a
   sandbox payment and its duplicate notification before switching Midtrans to
   production. Only switch to `SameSite=None` if frontend and API are on
   different sites; some browsers block third-party cookies, so a shared custom
   domain is preferred.
6. **Enable payment production carefully.** Replace sandbox credentials with
   production credentials through Railway's secret settings, set
   `MIDTRANS_IS_PRODUCTION=true`, then make a low-value controlled payment and
   verify its webhook, order state, and issued ticket. Confirm TLS and custom
   domains before accepting customer traffic.

### Backup and restore

For an export, use a trusted workstation with MySQL client tools; provide the
password at the prompt rather than putting it in the command line:

```sh
mysqldump --single-transaction --routines --triggers \
  --host="$MYSQL_HOST" --port="$MYSQL_PORT" --user="$MYSQL_USER" \
  --result-file=stagepass-backup.sql "$MYSQL_DATABASE"
```

Restore into a new or explicitly selected database, then point the service at
that database after verifying the restore:

```sh
mysql --host="$MYSQL_HOST" --port="$MYSQL_PORT" --user="$MYSQL_USER" \
  "$MYSQL_DATABASE" < stagepass-backup.sql
```

Store encrypted backups outside the application repository, restrict access,
and rehearse restore from a recent backup before launch. The backup file
contains personal and transaction data.

### Rollback

For an application-only rollback, promote the previous Vercel deployment and
redeploy the previous Railway backend release. The current schema updates are
additive; do not drop new columns/tables during an application rollback. For
data corruption or an incompatible database change, stop writes, restore a
verified backup to a separate database, validate it, and only then repoint the
backend. Do not overwrite the live database before confirming the restore.

Password recovery/email verification remain disabled. Refunds are customer
requests for manual admin review; admins can approve/reject at
`PATCH /api/orders/:orderId/refunds/:refundId` with
`{"status":"APPROVED"}` or `{"status":"REJECTED"}`. After carrying out an
approved refund outside StagePass, an admin marks it complete with
`{"status":"COMPLETED"}`. Each decision is written to refund status history;
completion marks the order/payment refunded and invalidates active tickets.
Approval releases numbered seats and invalidates tickets before the approved
refund is completed manually in Midtrans. The app does not issue Midtrans
refunds.
Configure production alerting and error-monitoring (for example, Sentry) before
launch; structured application logs are available in the Railway service logs.

