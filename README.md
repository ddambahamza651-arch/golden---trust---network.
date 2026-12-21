# Golden Trust Network

Golden Trust Network is a Pi Network-enabled identity and community foundation. The starter app includes a small sign-in interface, Pi authentication verified by the Pi Platform API, and email/password authentication for existing GTN accounts.

## Requirements

- Node.js 22 or later
- PostgreSQL
- A Pi app registered in the Pi Developer Portal

## Local development

1. Copy `.env.example` to `.env`; set `DATABASE_URL` and a strong `JWT_SECRET`.
2. Set `PI_SANDBOX=true` for a Pi sandbox app, and configure its development URL in the Pi Developer Portal.
3. Install dependencies with `npm ci`.
4. Run `npm run build && npm run migrate` to create/update the database schema.
5. Run `npm run dev` and open the server in Pi Browser for Pi sign-in.

Use `npm run build` to compile the TypeScript backend and `npm start` to run it. The Pi JavaScript SDK is loaded by the browser from Pi's official SDK host; it is not a server-side dependency.

## Authentication

- `POST /api/auth/pi` accepts `{ "accessToken": "..." }` from `Pi.authenticate(["username"], ...)`. The backend verifies that token against `GET https://api.minepi.com/v2/me`; it does not trust user identity fields sent by the browser. A GTN JWT is returned after verification.
- `POST /api/auth/register` creates a pending email account. Passwords must be at least 12 characters; pending accounts require activation before email login.
- `POST /api/auth/login` authenticates active email accounts and returns a GTN JWT.
- `GET /api/auth/me` returns the current user's profile and requires `Authorization: Bearer <GTN JWT>`.
- `GET /api/health` verifies database connectivity and is used by Railway.

Pi and email sign-ins create or use distinct account identities; account linking is not enabled. Pi payments are not implemented until a product purchase flow and payment rules are defined.

## Deployment

Set `DATABASE_URL`, a strong `JWT_SECRET`, `PI_API_URL=https://api.minepi.com`, `PI_SANDBOX=false`, and `NODE_ENV=production` in Railway. Keep any Pi server API key in Railway secrets only; it is never sent to the browser. Railway runs the checked-in, serialized database migrations before switching to the new deployment.
