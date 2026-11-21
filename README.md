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
   `Backend/database/seeds/002_sample_events.sql`.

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
published event search and details, and transactional order, simulated-payment,
ticket, refund-request, and staff check-in foundations. Public registration
always creates a CUSTOMER; development ADMIN and STAFF accounts can be seeded
from credentials in `Backend/.env`.

## Checks

- Frontend: `cd Frontend && npm run lint`, `npx tsc --noEmit`, and `npm run build`
- Backend: `cd Backend && npm run check && npm test && npm run db:check`

