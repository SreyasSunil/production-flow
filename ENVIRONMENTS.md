# CrewFlow — Environments

CrewFlow runs in three environments, chosen with `APP_ENV`. Changes go **Local → Demo → Live**: nothing reaches Live until it has been checked on Demo.

| | Local | Demo | Live |
|---|---|---|---|
| `APP_ENV` | `local` (default) | `demo` | `live` |
| Who uses it | The developer | Testers and prospective customers | Real staff and crew |
| Database | Embedded PGlite (`./data/crewflow`) | Hosted PostgreSQL (separate from Live) | Hosted PostgreSQL with backups |
| Data | Anything | Sample data only, can be reset any time | Real data only |
| Badge | Grey "Local" | Amber "Demo", tab title starts with `[Demo]` | None |
| Seed / reset scripts | Allowed | Allowed | Refused |
| First admin | Seed or `/setup` | Seed (`SEED_ADMIN_*`) | `/setup` on first visit |

## What Live enforces

The server refuses to start on Live unless:

- `DATABASE_URL` points to a hosted PostgreSQL database (no embedded database);
- `AUTH_SECRET` is set, at least 32 characters, and not a placeholder.

`npm run db:seed` and `npm run db:reset` exit immediately on Live, so real data can't be wiped by mistake.

Every environment sends security headers (no framing, no MIME sniffing, strict referrer, HSTS) and hides `X-Powered-By`. Session cookies are `secure` in production builds.

## Live checklist

1. Hosted PostgreSQL with automatic daily backups and point-in-time restore. Keep it separate from Demo.
2. Environment variables: `APP_ENV=live`, `DATABASE_URL=…`, `AUTH_SECRET=` a fresh random value (for example `openssl rand -base64 48`). Never reuse the Demo secret.
3. HTTPS only, through the host or a reverse proxy.
4. Deploy: `npm ci`, `npm run build`, `npm run db:migrate`, `npm start`. The app also applies migrations on boot.
5. Open the site: the first visit goes to **Set up your workspace**. The person who completes it becomes the Super Admin. Do this immediately after deploying.
6. Invite everyone else from **Administration → Users**. New users get a temporary password and must choose their own at first sign-in.
7. Health check: `GET /api/health`.

## Demo checklist

1. A separate hosted PostgreSQL database (a free tier is fine).
2. `APP_ENV=demo`, its own `DATABASE_URL` and `AUTH_SECRET`.
3. Seed sample data: set `SEED_ADMIN_EMAIL`, `SEED_ADMIN_PASSWORD` and `SEED_COMPANY_NAME`, then `npm run db:seed`.
4. Reset whenever needed with `npm run db:reset`.
