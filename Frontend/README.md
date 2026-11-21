# StagePass Frontend

Next.js App Router application for the StagePass interfaces. The frontend calls
the separate Express API; all database access belongs in `../Backend`.

Copy `.env.example` to `.env.local`, install dependencies with `npm install`,
then run `npm run dev` to serve the frontend at `http://localhost:3000`.

Run `npm run lint`, `npx tsc --noEmit`, and `npm run build` to validate changes.
