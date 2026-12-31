# Golden Trust Network

Golden Trust Network is a Pi Network-enabled identity and community foundation. The starter app includes a small sign-in interface, Pi authentication verified by the Pi Platform API, and email/password authentication for existing GTN accounts.

## Requirements

- Node.js 22 or later
- PostgreSQL and a Pi app registered in the Pi Developer Portal for real authentication

## Local development

1. Copy `.env.example` to `.env`.
2. Set `DEMO_MODE=true` to run a contest preview without a database or Pi authorization. The preview uses a clearly labeled sample profile and disables authentication endpoints.
3. For real authentication, set `DEMO_MODE=false`, `DATABASE_URL`, and a strong `JWT_SECRET`.
4. Set `PI_SANDBOX=true` for a Pi sandbox app, and configure its development URL in the Pi Developer Portal.
5. Install dependencies with `npm ci`.
6. Run `npm run build`; for real authentication, also run `npm run migrate` to create/update the database schema.
7. Run `npm run dev`. Open the server in Pi Browser for real Pi sign-in.

Use `npm run build` to compile the TypeScript backend and `npm start` to run it. The Pi JavaScript SDK is loaded by the browser from Pi's official SDK host; it is not a server-side dependency.

## Authentication

- `POST /api/auth/pi` accepts `{ "accessToken": "..." }` from `Pi.authenticate(["username"], ...)`. The backend verifies that token against `GET https://api.minepi.com/v2/me`; it does not trust user identity fields sent by the browser. A GTN JWT is returned after verification.
- `POST /api/auth/register` creates a pending email account. Passwords must be at least 12 characters; pending accounts require activation before email login.
- `POST /api/auth/login` authenticates active email accounts and returns a GTN JWT.
- `GET /api/auth/me` returns the current user's profile and requires `Authorization: Bearer <GTN JWT>`.
- `GET /api/health` verifies database connectivity and is used by Railway.

Pi and email sign-ins create or use distinct account identities; account linking is not enabled. Pi payments are not implemented until a product purchase flow and payment rules are defined.

## Deployment

For a contest preview before Pi authorization, set `DEMO_MODE=true` in Railway. The app can start without a database, skips migrations, and disables authentication routes; the sample profile is not a real account.

### Railway production setup

The repository is configured to build with Railpack, run database migrations before deployment, and check `/api/health`. Before deploying real authentication:

1. Add a Railway PostgreSQL service and set `DATABASE_URL` to its connection URL.
2. Set these variables on the app service:
   - `DEMO_MODE=false`
   - `NODE_ENV=production`
   - `JWT_SECRET` to a randomly generated secret of at least 32 bytes
   - `JWT_EXPIRES_IN=24h` (or another positive duration such as `12h`)
   - `PI_API_URL=https://api.minepi.com`
   - `PI_SANDBOX=false` for the production Pi app, or `true` while testing with Pi Sandbox
3. Configure the matching Railway public URL in the Pi Developer Portal and complete any required Pi app authorization.

The app now fails startup with a clear error if required real-auth settings are missing or invalid. Railway runs the checked-in, serialized database migrations before switching to the new deployment. Keep any Pi server API key in Railway secrets only; it is never sent to the browser.
