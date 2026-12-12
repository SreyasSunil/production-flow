# CrewFlow — Developer Guide

Practical guide for setting up, extending and operating the CrewFlow codebase. For architecture, schema and current status see `PROJECT_CONTEXT.md`.

---

## 1. Quick Start

```powershell
cd <path-to-repo>
npm install
Copy-Item .env.example .env
npm run setup      # apply migration + seed the empty workspace
npm run dev        # http://localhost:3000
```

The seed creates the first admin from `SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD` in `.env`. If no password is set it generates one and prints it once in the terminal. You'll be asked to choose your own password at first sign-in. Skip the seed entirely to use the `/setup` page instead (that's how Live starts).

Environments (`APP_ENV`) are described in `ENVIRONMENTS.md`.

Useful commands:

| Command | Effect |
|---|---|
| `npm run dev` | Next dev server on port 3000 (Turbopack) |
| `npm run dev:webpack` | Dev server with the classic webpack compiler, if Turbopack misbehaves |
| `npm run build` / `npm start` | Production build / serve |
| `npm run lint` (`tsc --noEmit`) | Type check |
| `npm test` | Vitest suite (in-memory PGlite) |
| `npm run db:migrate` | Apply/generate schema |
| `npm run db:seed` | Bootstrap the empty workspace (roles, designations, admin) |
| `npm run db:reset` | Truncate all tables + restore the empty workspace |
| `npm run db:demo` | Add sample crew, projects, visas and bookings (once; not on Live; stop the dev server first) |
| `npx tsx scripts/reset.ts --no-seed` | Truncate only |

> **Stop the dev server before running seed/reset.** PGlite is a single-process file database and concurrent writers can corrupt or lock the directory.

### Using real PostgreSQL

Set `DATABASE_URL` in `.env`; the app applies migrations and immutability triggers on boot.

```env
DATABASE_URL=postgresql://crewflow:crewflow@localhost:5432/crewflow
DATABASE_POOL_MAX=10
```

The same schema, migrations and triggers run against both drivers.

---

## 2. Architecture Principles

1. **Server is the source of truth.** Validate every payload with Zod and authorize inside the route/service. Hiding UI is cosmetic.
2. **History is append-only.** `assignment_change_events` and `audit_logs` have DB triggers rejecting UPDATE/DELETE. Never work around them.
3. **No denormalized people lists.** One assignment row per employee × project × designation × date range.
4. **Transactions for multi-write flows.** Assignment write + change event + audit + notifications happen together.
5. **Calendar dates vs instants.** Scheduling uses `YYYY-MM-DD`; event timestamps are server-generated `timestamptz`.
6. **Compute derived data.** Conflicts, utilisation and gaps are calculated, never stored.
7. **Cancel, don't delete.** Assignments are cancelled so history and foreign keys stay valid.

---

## 3. Directory Map

```
src/
├── app/
│   ├── (app)/                     # authenticated shell + pages
│   │   ├── overview/  calendar/  projects/  projects/[id]/
│   ├── team/  team/[id]/  assignments/  history/
│   │   ├── analytics/  admin/  settings/  guide/
│   ├── api/                       # route handlers (auth, projects, assignments, …)
│   ├── login/                     # public login
│   ├── layout.tsx  globals.css
├── components/
│   ├── shell/                     # app-shell, sidebar, topbar, palette, session, nav-config
│   ├── ui/                        # design-system primitives
│   ├── assignments/               # assignment table, replace-team dialog
│   ├── calendar/                  # day/week/month/year/timeline/resource views
│   ├── forms/                     # project, employee, assignment, availability, milestone, user
│   ├── dialogs/                   # confirm dialog
│   └── charts.tsx, history-timeline.tsx, status.tsx, export-buttons.tsx
├── lib/
│   ├── auth.ts                    # session validation, current user, request meta
│   ├── password.ts                # scrypt hash/verify (import this from scripts, not auth.ts)
│   ├── permissions.ts             # permission catalog + default roles
│   ├── api.ts                     # api() wrapper, requireApiPermission, parsing
│   ├── validation.ts              # all Zod schemas
│   ├── queries.ts                 # TanStack Query hooks
│   ├── client.ts                  # apiFetch + queryKeys
│   ├── dates.ts                   # date-only helpers
│   ├── constants.ts               # statuses, labels, colours
│   ├── types.ts                   # shared DTOs
│   └── errors.ts  utils.ts
└── server/
    ├── db/                        # schema.ts, client.ts (dual driver + triggers)
    ├── services/                  # domain logic
    ├── assignments/conflicts.ts   # conflict engine
    ├── authz.ts                   # project scoping
    ├── events.ts                  # history/audit/notification writers
    └── repository.ts              # shared projections and mappers
```

Other top-level folders:

```
scripts/     migrate.ts, seed.ts, reset.ts
drizzle/     0000_exotic_deadpool.sql
tests/       conflicts, authorization, assignment-history, helpers/fixtures
data/        PGlite database files (git-ignored)
```

---

## 4. Adding a Feature — Checklist

1. **Schema** — edit `src/server/db/schema.ts`, run `npm run db:generate`, commit the migration, then `npm run db:migrate`.
2. **Validation** — add/extend the Zod schema in `src/lib/validation.ts`.
3. **Permission** — add any new key to `PERMISSIONS` and grant it to default roles in `src/lib/permissions.ts`.
4. **Service** — put logic in `src/server/services/*`; accept `db` + `AuthUser`, check project access, wrap multi-writes in `db.transaction`.
5. **Route** — add `src/app/api/**/route.ts` using `api()` + `requireApiPermission(...)`.
6. **Client** — add a hook in `src/lib/queries.ts` using `apiFetch`/`queryKeys`; invalidate related keys after mutations.
7. **Page/UI** — build with existing primitives; gate actions with `can(user, key)`.
8. **Tests** — extend `tests/` for new scheduling, authorization or history behavior.
9. **Docs** — update `PROJECT_CONTEXT.md` (status + changelog) and this guide if conventions change.

### Route handler shape

```ts
import { api, parseBody, requireApiPermission } from "@/lib/api";

export const POST = api(async (req) => {
  const user = await requireApiPermission("assignments.create");
  const input = await parseBody(req, assignmentCreateSchema); // 422 on bad input
  const db = await getDb();
  return createAssignment(db, user, input, await requestMeta());
});
```

Errors thrown as `ForbiddenError`, `NotFoundError`, `ValidationError` or `ConflictError` are converted to consistent JSON by `api()`.

---

## 5. Assignment Engine

### Create (server)

```
requireApiPermission('assignments.create')
  → assertProjectAccess(project, 'manage')
  → validate start <= end
  → detectConflicts()          // overlap, leave, inactive, outside window, role mismatch
  → blocking conflicts && !override → 409 { details.conflicts }
  → override requires assignments.override_conflicts + reason ≥ 10 chars
  → TX: insert assignment → change event → audit → notifications
```

### Update / replace / extend

Diff the patch against the current row, then write **one** change event containing previous/new values for every changed field. The dominant type is chosen from: `reassigned`, `role_changed`, `dates_changed`, `extended`, `shortened`, `status_changed`, `notes_updated`, `updated`. `version` is incremented for optimistic concurrency.

- Replacement: `POST /api/assignments/[id]/replace` records a `reassigned` event and closes the old allocation.
- Bulk assign: `POST /api/assignments/bulk` writes per-person assignments/events in one transaction.
- Conflict preview: `GET /api/assignments/conflicts?projectId=&employeeId=&startDate=&endDate=`.
- Cancel: `DELETE /api/assignments/[id]` with a reason (status becomes `cancelled`).

### Conflict rules

| Type | Severity | Meaning |
|---|---|---|
| `overlap` | error | Same person booked on overlapping dates |
| `availability` | error | Overlaps approved leave/unavailability/travel |
| `inactive_employee` | error | Team member status is not active |
| `outside_project` | warning | Allocation extends beyond project window |
| `role_mismatch` | info | Assigned role differs from designation |

Calendar conflict indicators are computed in memory for display; writes always re-check on the server.

---

## 6. RBAC

- Catalog: `src/lib/permissions.ts` (`PERMISSIONS`, 29 keys across Projects, Assignments, People, Calendar, History, Analytics, Administration).
- Defaults: `DEFAULT_ROLES` — Super Admin (everything), Head of Department (every non-`admin.*` permission) and Higher Authority (view, history, analytics, exports). Team members do not sign in. Editable in **Administration → Roles & permissions**.
- `syncRoles(db)` in `src/server/roles-sync.ts` runs from `scripts/migrate.ts` and `scripts/seed.ts`. It is idempotent: upserts the catalog, creates missing default roles, gives Super Admin every key, and moves users off `LEGACY_ROLE_KEYS` to Higher Authority before deleting those roles. When you add a permission, decide whether HOD (`WORKFLOW_PERMISSIONS`) or Higher Authority (`VIEW_PERMISSIONS`) gets it; existing databases pick up new keys for Super Admin on the next migrate. Give a new key `since: "x.y.z"` and the default roles that include it get it once on upgrade (tracked in the `roles.known_permission_keys` setting), without overriding later admin choices.
- Checks: `requireApiPermission(key)` in routes; `can(user, key)` client-side for UI only.
- Project scope: all three login roles are global (`isGlobalRole`). The scoped path (projects a user created or is staffed on, managerial designation for managerial actions) is kept for any custom role added later.
- Sensitive data: document and visa numbers are not stored. `employees.view_sensitive` decides whether OneDrive links are returned (`visibleLink()` in `src/server/services/employee-records.ts`); without it the API sends `link: null, linkHidden: true`. Never put links in audit metadata.
- Crew scope: `AuthUser.crewScope` holds the login's department and branch ids (`null` = all; Super Admin is always all). Use `crewScopeCondition(user)` in queries over `employees`, and `assertCrewAccess(db, user, employeeId)` before reading or changing anything that belongs to one crew member: out-of-scope crew throw "Crew member not found." so their existence isn't revealed. Any new crew-facing query must apply one of them.
- Never trust IDs or permissions from the client — always re-check server-side.
- PATCH routes parse with `parsePatch(req, schema.partial())`, not `parseBody`. Zod 4 still applies `.default()` to missing fields of a partial schema, so `parseBody` would reset them.

### Status board and travel (2.2.0)

- `src/server/services/board.ts` → `getBoard()` resolves each cell in order: typed code (`crew_day_status`), trip travel / arrival / leaving day, booking (project `board_code` or code), approved availability mapped by legend `system_key`, then plain "in the country". Totals count everyone matching the filters, not just the page.
- `src/server/services/travel.ts` owns trips and visa days. `syncTripForAssignment()` runs after every booking create / update / bulk add; `syncTripsForProject()` / `syncTripsForEmployee()` after a project's country or dates, or a person's branch, change. Trips edited by hand (`auto_managed = false`) are never touched by the sync.
- Visa days are the union of trip days per visa from the first trip, so the board shows the right KSA-n in any month. `checkTrip()` returns conflicts (error = blocks, warning = nearing the limit); `visaConflictsForBooking()` feeds them into `detectConflicts()`.
- Country matching goes through `src/lib/countries.ts` (`sameCountry`, `countryShort`), so "KSA", "Saudi" and "Saudi Arabia" line up.

---

## 7. Database Notes

- PGlite lives in `data/crewflow` (`PGLITE_DATA_DIR`).
- Migrations and immutability triggers run automatically in `createStandaloneDb()` / `getDb()`.
- To reset: stop dev server, `npm run db:reset`.
- Trigger test:
  ```sql
  UPDATE assignment_change_events SET reason = 'x'; -- must fail
  DELETE FROM audit_logs;                          -- must fail
  ```
- Keep queries index-friendly: filter assignments by `employeeId`/`projectId` plus date range.
- History joins: `historyColumns()` references aliases (`prev_employee`, `new_employee`, `prev_role`, `new_role`). Any query selecting those columns **must** join the corresponding aliases from `historyJoins()`, or Postgres throws “table is not part of the query”.
- When writing SQL, use Drizzle column objects and `sql` placeholders; avoid raw string interpolation of user input.

---

## 8. UI Conventions

- Tokens live in `src/app/globals.css` (`@theme`). The sidebar is always dark; the workspace follows the light/dark theme.
- Dark mode: keep writing normal light classes (`bg-white`, `text-slate-700`, `bg-amber-50`); `src/app/theme-dark.css` re-points them under `html.dark`. Use a `dark:` class only where that mapping is wrong, e.g. a `bg-slate-900 text-white` chip (it would turn light with white text) needs `dark:bg-indigo-500`. Panels that are dark in both themes add `pf-dark-surface`.
- Glass: `<Card>` is frosted via `pf-card` (components layer, so `bg-*` classes on a Card still win). Bars use `pf-glass`, overlays `pf-glass-strong`.
- Motion: animation classes are Tailwind `@utility`s in `globals.css` (`pf-pop`, `pf-dialog-in`, `pf-fade-out` …), so variants like `data-[state=open]:pf-pop` work. Use `pf-stagger` on a grid to stagger its children and `pf-lift` on clickable cards. Reduced motion is handled globally.
- Theme API: `useTheme()` / `ThemeToggle` / `ThemeSegmented` from `src/components/theme.tsx`. Branding (`SrMark`, `CraftedBy`, `AboutDialog`, `Splash`, `ConsoleSignature`) lives in `src/components/brand.tsx`; keep it subtle.
- Status/role colours come from `src/lib/constants.ts`; always pair colour with a label or icon.
- Use dialogs for create/edit, inline confirmation for destructive actions, and rows that navigate on click.
- Tables use `TableShell` + `<table>` + `Th`/`Td`/`Tr`. `TableShell` only provides scroll/border wrappers — always render a real `<table>` inside it (otherwise React hydration complains that `<thead>`/`<tbody>` are children of `<div>`).
- Mobile: dense calendar grids collapse to `MobileAgenda`; sidebar becomes a bottom nav.
- Keyboard: `⌘K` / `Ctrl+K` opens search; `/` also opens it; `[` collapses the sidebar; `Esc` closes dialogs. Keep the skip link, `aria-current` on navigation and `aria-label` on icon-only buttons.
- Toasts via Sonner. Loading states use the page-shaped skeletons in `src/components/skeletons.tsx` (`CalendarSkeleton`, `TableSkeleton`, `PersonCardGridSkeleton`, `DetailSkeleton`, `TimelineSkeleton`, `AnalyticsSkeleton`, `FormCardSkeleton`, `ListSkeleton` …) wrapped in `SkeletonRegion`, never spinners. A new route gets a `loading.tsx` that renders the same skeleton its page shows while data loads. A small `Spinner` is only for background refetches next to a count.
- Animations that end in a transform must end on `transform: none`, or fixed-position children get positioned against that element instead of the window.
- Import charts from `@/components/charts-lazy`, not `@/components/charts`, so Recharts (~150 KB) only loads when a chart is shown.
- Judge speed on a production build (`npm run build && npm start`), not the dev server: dev compiles each route on first visit and ships unminified code.
- Pages in `(app)` are client components; dynamic route params come from `useParams()`.

---

## 9. Testing

```bash
npm test          # run once
npm run test:watch
```

Configuration: `vitest.config.ts` forces `PGLITE_DATA_DIR=memory://` and a test `AUTH_SECRET`. Fixtures in `tests/helpers/fixtures.ts` create a fresh DB, roles, users, team members, projects and helpers for raw assignments.

Required coverage:

- **Scheduling:** clean allocation, double-booking, cancelled rows ignored, leave/availability, inactive team members, outside-project warning, edit exclusion, role mismatch.
- **Authorization:** exactly three login roles, full super-admin catalog, `admin.*` only for Super Admin, HOD workflow rights, Higher Authority read-only and masked, global-role policy, project visibility, managerial access, unknown project. `roles-sync.test.ts` covers retiring legacy roles.
- **Employee records:** document expiry status, link hiding and audit redaction, expiring list, asset return audit and date validation.
- **Travel and board:** visa days across trips, low-days warning and hard stop with override, single-entry and expired visas, trips following bookings and stopping once edited, board cell priority and counter, code delete guards, new permissions granted once.
- **Crew records:** branch/department scope, out-of-scope = not found, visa due date and alert window, expiry from validity, delete guards for in-use branches and visa types, level reorder and seniority sort, job title uniqueness per department.
- **Passwords and setup:** own change, admin reset, forced change, first-run setup once only, Live config and seed guards.
- **History integrity:** event per mutation with original values retained, conflict block + authorized override, override permission rejection, DB-level immutability for both tables.

When asserting driver errors, remember Drizzle wraps the cause; walk `error.cause` (see `errorChainMessage` in `tests/assignment-history.test.ts`).

---

## 10. Build & Deployment

- `npm run build` then `npm start`.
- **Versioning:** bump the version on every change — minor for features, patch for fixes — with `npm version <x.y.z> --no-git-tag-version` (updates `package.json` and the lock file together), and start the change-log entry in `PROJECT_CONTEXT.md` with that version. The About dialog and console show the version and build date, injected by `next.config.ts`.
- `@tailwindcss/node` is pinned to `magic-string@0.30.21` via `package.json` overrides. Tailwind 4.3.5 otherwise pulls ESM-only `magic-string@1.x`, which breaks Next 15's webpack CSS loader with `ERR_REQUIRE_ESM`.
- `next`'s nested `postcss` is pinned to `8.5.34` via overrides (Next 15.5 bundles a vulnerable 8.4.31). Drop it when upgrading Next to a release that ships a patched postcss.
- Set `APP_ENV` (`demo` or `live`), `DATABASE_URL` to managed PostgreSQL and a strong `AUTH_SECRET` (32+ random bytes). Live won't start without them. Full checklist: `ENVIRONMENTS.md`.
- Run `npm run db:migrate` during release; the app also self-migrates on boot.
- Health check: `GET /api/health`.
- Back up production Postgres (`pg_dump` nightly + WAL). PGlite is for local development only.
- Terminate TLS at the reverse proxy; session cookies are `secure` in production.

---

## 11. Common Pitfalls

- Forgetting a transaction around assignment + history + audit writes.
- Using `new Date("YYYY-MM-DD")` (local time) instead of `src/lib/dates.ts`.
- Deleting assignments instead of cancelling them.
- Adding a permission key without granting it to default roles.
- Storing people/roles as comma-separated strings instead of relational rows.
- Selecting `historyColumns()` without the `historyJoins()` alias joins.
- Rendering `<thead>`/`<tbody>` directly inside `TableShell` without a `<table>`.
- Running seed/reset while the dev server holds the PGlite file.
- Writing directly to immutable tables in scripts or maintenance jobs.
- Assuming `ApiError.details` is always present: it is only set for field-validation errors (an array). Conflict details (409) are not passed through to forms.
- Deactivating someone who is still booked: the server refuses (409). Release, replace or cancel their upcoming bookings first.
