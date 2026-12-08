# ProductionFlow — Technical Context & Project Overview

> Living document. Update this file after every material change. It is the single source of truth for architecture, data model, implementation status, verification results and build notes.

**Last updated:** 2026-12-08 (bug fixes from full review and end-to-end test)

---

## 1. Project Overview

**ProductionFlow** is a scheduling calendar for production teams: Project Manager, Production Manager, Production Coordinator and Project Coordinator.

**Core mission (priority order):**

1. **Master Production Calendar** — complete visual visibility of every project and every person's schedule.
2. **Resource Allocation** — flexible assignment, reassignment, extension and replacement of personnel across project timelines.
3. **Historical Tracking** — complete, immutable, searchable records of every assignment change.

It is deliberately **not** a generic project-management tool. Projects are timeline bars; people are date-based allocations; every scheduling decision is captured in an append-only history and audit trail.

---

## 2. Tech Stack

| Layer | Technology | Version | Notes |
|---|---|---|---|
| Framework | Next.js (App Router) | 15.5.29 | Route handlers + server components |
| UI runtime | React | 19.1.0 | Client pages use TanStack Query |
| Language | TypeScript | 5.9.2 | `strict: true`; `tsc --noEmit` clean |
| Styling | Tailwind CSS | 4.3.5 | `@tailwindcss/postcss`, design tokens in `globals.css` |
| UI primitives | Radix UI + custom shadcn-style wrappers | — | Components live in `src/components/ui` |
| Forms / validation | Zod 4 (server) + controlled React forms | — | One shared schema source in `src/lib/validation.ts` |
| Server state | TanStack Query | 5.108.6 | `src/lib/queries.ts`, `src/lib/client.ts` |
| Charts | Recharts | 3.11.3 | Wrappers in `src/components/charts.tsx` |
| Dates | date-fns | 4.4.0 | Date-only helpers in `src/lib/dates.ts` |
| Icons / toasts | Lucide React, Sonner | — | — |
| ORM | Drizzle ORM | 0.45.4 | Type-safe SQL, relational schema |
| Local DB | @electric-sql/pglite | 0.6.1 | Embedded Postgres (WASM), zero external services |
| Production DB | pg (node-postgres) | 8.23.1 | Connection pooling |
| Migrations | drizzle-kit | 0.31.11 | Generated SQL applied on boot |
| Auth | Custom session cookies | — | SHA-256 token hash, scrypt passwords |
| Tests | Vitest | 3.2.4 | Node 20 compatible |

**Package override:** `@tailwindcss/node` is forced to `magic-string@0.30.21`. Tailwind 4.3.5 pulls ESM-only `magic-string@1.x`, which Next 15's webpack loader cannot `require()`, breaking `next build`. Remove the override only when Tailwind/Next fix this upstream.

---

## 3. Runtime Architecture

### Page routes (`src/app/(app)`)

| Route | Purpose |
|---|---|
| `/calendar` | Primary team schedule — Team, Week, Month and Timeline views |
| `/projects` | Searchable, filterable project list + create / duplicate / archive |
| `/projects/[id]` | Project detail: overview, staffing, milestones, timeline, edit |
| `/team` | Production team directory with designation/status filters |
| `/team/[id]` | Team profile: Schedule, Availability, History, Profile |
| `/history` | Immutable change-event timeline with filters and pagination |
| `/settings` | Profile, password, notifications, workspace defaults, shortcuts |
| `/guide` | In-app quick start: add team, create production, schedule people |
| `/login` | Session login |

The primary navigation is deliberately small: **Calendar**, **Projects**, **Team**, **History**, **Quick start** and **Settings**. Overview, assignments, analytics and administration remain available by URL and from the account menu for admins, but are not part of the day-to-day production-team flow.

All authenticated pages are client components inside the app shell. The server layout loads the session user; `AppShell` provides `SessionProvider`, sidebar, topbar, command palette and notifications.

### API routes (`src/app/api`)

- **Auth:** `auth/login`, `auth/logout`, `auth/me`, `auth/password`
- **Projects:** CRUD, `archive`, `restore`, `duplicate`, `milestones`, milestone CRUD
- **Assignments:** list/create, `[id]` get/update/cancel, `[id]/replace`, `bulk`, `conflicts`
- **People:** employees CRUD, availability CRUD
- **Calendar:** range query, saved views CRUD
- **History:** list, filter options
- **Insights:** overview, analytics
- **Admin:** users, role permissions, departments, designations, skills, workspace settings, audit log
- **Utility:** `lookups`, `search`, `notifications`, `notifications/read`, `settings`
- **Export:** CSV projects / assignments / calendar (`from`/`to`) and `.ics` calendar export
- **Health:** `/api/health`

Route handlers use `api()` from `src/lib/api.ts`, which wraps errors, parses input and returns consistent `{ error: { message, code, details } }` payloads. Every route calls `requireApiPermission(...)` first.

### Server services (`src/server/services`)

`projects`, `assignments`, `employees`, `calendar`, `history`, `analytics`, `admin`, `lookups`, `milestones`, `notifications`, `saved-views`, `search`, `settings`, `exports`. Services accept `db` + `AuthUser` and are responsible for authorization scope, transactions, conflict checks, history events, audit writes and notifications.

Supporting modules:

- `src/server/authz.ts` — project visibility predicates, `assertProjectAccess`
- `src/server/assignments/conflicts.ts` — conflict detection engine
- `src/server/events.ts` — `recordAssignmentEvent`, `writeAudit`, notification fan-out
- `src/server/repository.ts` — shared assignment/history projections and mappers
- `src/server/db/client.ts` — dual-driver DB + immutability triggers

---

## 4. Database

**Dialect:** PostgreSQL. **Driver:** embedded PGlite (`./data/productionflow`) by default, `pg` when `DATABASE_URL` is set. Same schema, migration and triggers for both.

- Migration: `drizzle/0000_exotic_deadpool.sql`
- Runner: `scripts/migrate.ts` (`npm run db:migrate`)
- Seed: `scripts/seed.ts` (`npm run db:seed`) — empty workspace bootstrap only (roles, four production designations, admin login, defaults; no projects, people or assignments)
- Reset: `scripts/reset.ts` (`npm run db:reset`, `--no-seed` supported)
- Setup: `npm run setup` = migrate + seed

### Tables (22)

1. `roles` — RBAC roles (key, name, rank, system flag)
2. `permissions` — atomic permission catalog
3. `role_permissions` — role ↔ permission
4. `users` — login accounts, optional team link
5. `sessions` — hashed session tokens, expiry, IP/UA
6. `departments` — operational groups
7. `designations` — job titles (category, managerial flag)
8. `skills` — capability catalog
9. `employees` — team profiles (status, capacity, timezone, colour)
10. `employee_skills` — team skill with level / experience
11. `employee_availability` — leave, travel, training, unavailable windows
12. `clients`
13. `venues`
14. `projects` — production record (status, priority, dates, archive)
15. `project_milestones` — load-in, setup, rehearsal, show, strike, load-out, custom
16. `project_staffing_requirements` — required headcount per designation
17. `project_assignments` — **core**: one row per employee × project × designation × date range
18. `assignment_change_events` — **immutable** before/after change history
19. `audit_logs` — **immutable** workspace audit trail
20. `notifications` — per-user notifications
21. `settings` — JSONB key/value workspace + user settings
22. `saved_calendar_views` — personal calendar configurations

### Immutability

- Application code only ever **inserts** into `assignment_change_events` and `audit_logs`.
- `BEFORE UPDATE OR DELETE` triggers raise `restrict_violation` with an “immutable / append-only” message. Triggers are re-applied on every boot so a fresh PGlite file or managed Postgres is protected automatically.
- Tests assert that direct `UPDATE` and `DELETE` fail for both tables.

### Indexes & constraints

- `(employeeId, startDate, endDate)` on assignments — overlap lookups
- `(projectId, startDate, endDate)` on assignments — timeline queries
- `(employeeId, startDate, endDate)` on availability — leave checks
- Check constraints enforce `start <= end` on assignments, availability and projects; headcount `>= 0`
- Unique constraints on role keys, permission keys, department name/code, project codes, employee codes, session token hashes

---

## 5. Assignment Engine

### Create flow

```
requireApiPermission("assignments.create")
  → assertProjectAccess(project, "manage")
  → validate date range
  → detectConflicts(...)
  → blocking conflict && no override  → 409 + conflict list
  → override requires permission + reason ≥ 10 characters
  → transaction:
       insert assignment (version 1)
       insert assignment_change_event ("created")
       audit log
       notify stakeholders
```

### Update / replace / extend

Every patch is diffed against the stored row. One event records the dominant change type (`reassigned`, `role_changed`, `dates_changed`, `extended`, `shortened`, `status_changed`, `notes_updated`, `updated`) plus previous/new values for **all** changed fields. `version` is incremented for optimistic concurrency. Replacement uses the dedicated `[id]/replace` flow; bulk assignment writes one assignment + event per person.

### Conflict rules

| Type | Severity | Meaning |
|---|---|---|
| `overlap` | error | Person already booked on an overlapping date range |
| `availability` | error | Overlaps approved leave / unavailability / travel |
| `inactive_employee` | error | Team member status is not active |
| `outside_project` | warning | Allocation extends beyond the project window |
| `role_mismatch` | info | Assigned role differs from the person's designation |

Calendar loads compute a lightweight overlap map in memory for indicators; writes always re-run the authoritative server check.

---

## 6. RBAC

Permission catalog: `src/lib/permissions.ts` (7 groups, 25 keys). Roles are stored in the DB and editable at **Administration → Roles & permissions**. The `super_admin` role always receives the full catalog on seed.

| Role | Scope |
|---|---|
| Super Admin | Everything, including users, roles, taxonomy and workspace settings |
| Management | All projects, scheduling, team, overrides, analytics, exports (no system admin) |
| Project Manager | Projects they own/staff; create/edit/archive, scheduling, overrides on scoped projects |
| Production Manager | Staffing and scheduling on scoped projects; **cannot** override conflicts |
| Production Coordinator | Day-to-day scheduling and availability on scoped projects; **cannot** override conflicts |`r`n| Project Coordinator | Read-only scheduling, team, calendar, history and exports |

- Global project visibility: Super Admin and Management only.
- Other roles see projects they created or are assigned to.
- Managerial access to a scoped project additionally requires a managerial designation on that project.
- Production Coordinators can schedule and manage availability. Project Coordinators are read-only by policy (no create/update/delete permissions).

---

## 7. Calendar

- Views: **Team** (default resource rows), **Week**, **Month** and **Timeline (Gantt)**.
- Week starts Monday; all scheduling dates are `YYYY-MM-DD` strings.
- Month/week grid supports drag-to-move and edge-resize; changes PATCH the assignment and re-run conflict checks.
- Filters: project, status, department, designation, team member, conflicts only.
- Saved views: create/apply/delete personal views (`saved_calendar_views`).
- Conflict banner links to filtered conflicts; per-assignment conflict indicators.
- Mobile: dense grids collapse to an agenda list.
- Export: `.ics` download and printable schedule; CSV via export routes.

---

## 8. UI / Design System

- Dark collapsible sidebar (`#0a0f1d`), light workspace canvas, indigo/violet accents, Linear/Notion/Monday-inspired density.
- Custom primitives: `button`, `card`, `input`, `controls` (Tabs, Switch, Checkbox, Progress, Avatar, Skeleton), `dialog`, `dropdown-menu`, `popover`, `badge`, `layout-bits` (PageHeader, StatCard, EmptyState, TableShell, Th/Td/Tr).
- Shared domain components: status chips, history timeline, assignment table, replace-team dialog, calendar views, charts, forms, export buttons.
- Shell: responsive sidebar + mobile bottom nav, global search palette (`⌘K`), notifications, account menu, create menu, recently viewed, keyboard shortcuts.
- Toasts via Sonner; loading skeletons; permission-aware navigation.

---

## 9. Seed Data

`scripts/seed.ts` bootstraps an **empty production-team workspace**. It intentionally creates no operational data:

- 6 roles and the full permission catalog
- Management and Production departments
- 4 production designations: Project Manager, Production Manager, Production Coordinator, Project Coordinator
- 5 generic skills
- 1 admin login and the default workspace/notification settings
- Startup audit entry and onboarding notification

There are **0 employees, 0 projects, 0 assignments, 0 availability blocks and 0 saved views** after seeding.

Admin account — password `Production@123`:

| Email | Role |
|---|---|
| `admin@productionflow.io` | Super Admin |

`npm run db:reset` truncates every application table and restores this same empty workspace. Use it whenever you want to start over with real data.

---

## 10. Verification & Tests

```bash
npx tsc --noEmit     # clean
npm test             # 30 tests / 4 files, all passing
npm run build        # production build succeeds
```

Test files (`tests/`):

- `conflicts.test.ts` (8) — clean allocation, double-booking, cancelled rows ignored, leave, inactive team members, outside-window warning, edit exclusion, role mismatch.
- `authorization.test.ts` (13) — permission catalog integrity, admin isolation, production-coordinator scheduling rights, production-role ranking, project-coordinator read-only, global-role policy, production-manager override policy, project scoping, staffed vs managerial access, unknown project.
- `assignment-history.test.ts` (5) — event per mutation with original values retained, conflict block + authorized override, override permission rejection, DB-level immutability for both history tables.
- `team-and-analytics.test.ts` (4) — analytics month buckets span the selected window; deactivation refused while upcoming bookings exist and allowed once they are cancelled; inactive people with bookings in range still appear on the calendar.

Tests use an isolated in-memory PGlite DB (`PGLITE_DATA_DIR=memory://`, `AUTH_SECRET` set in `vitest.config.ts`).

### Browser smoke test (dev server, Super Admin)

Verified with no console errors: login, calendar (Team/Week/Month/Timeline, first-run setup card, filters), projects list/detail, team list/detail, history, quick-start guide, settings, global search, add-team dialog, new-project dialog and new-assignment dialog. The add team → create production → schedule someone flow was completed end-to-end, then the database was reset to an empty workspace.

Verified RBAC end-to-end as Project Coordinator: Administration nav hidden, `/admin` shows access-required state, `GET /api/admin` returns `403`.

Verified conflict enforcement end-to-end: `POST /api/assignments` for an already-booked team member returns `409` with human-readable overlap details.

---

## 11. Environment Variables

| Variable | Purpose | Default |
|---|---|---|
| `AUTH_SECRET` | Secret used in session-token hashing | dev fallback — set in production |
| `DATABASE_URL` | PostgreSQL connection string; empty = embedded PGlite | empty |
| `PGLITE_DATA_DIR` | Embedded DB directory, or `memory://` for tests | `./data/productionflow` |
| `DATABASE_POOL_MAX` | `pg` pool size | `10` |

Session cookie: `pf_session` (httpOnly, sameSite=lax, secure in production, 30-day TTL).

---

## 12. Conventions

- **No comma-separated people or role lists** — always relational rows/join tables.
- **Server-side authorization** on every sensitive read and every mutation; UI hiding is cosmetic.
- **Immutable history** — never update/delete change events or audit rows, including in scripts.
- **Transactions** for assignment + event + audit + notification writes.
- **Calendar dates** are `YYYY-MM-DD`; instants are `timestamptz` and server-generated.
- **Compute derived metrics** (conflicts, utilisation, gaps) rather than storing them.
- **Date helpers** in `src/lib/dates.ts`; never `new Date("YYYY-MM-DD")` in local time.
- **Cancel, don't delete** assignments so references and history survive.
- **Update this document** whenever schema, architecture, status or verification changes.

---

## 13. Build Notes & Change Log

### 2026-12-08 — Review fixes
- Login page no longer pre-fills or prints the default admin credentials; Sign in stays disabled until the form has hydrated (an early click used to fall through to a native GET submit).
- Analytics "Production volume" now buckets every month of the selected window (it previously showed the 12 months *before* the window). Monthly counts on analytics and overview now respect project visibility, and the "completed" series is computed.
- Deactivating a team member (DELETE or status → inactive) is refused with a 409 listing their upcoming bookings; release, replace or cancel them first. Anyone ever booked (including only-cancelled bookings) is deactivated, never hard-deleted — the hard delete used to fail with a 500.
- Calendar shows inactive people who still hold a booking in range, so those bookings never silently disappear.
- `api()` returns 404 for a malformed `[id]` route segment instead of a 500.
- CSV exports page through all rows (previously capped at 200 projects / 500 assignments).
- Calendar bars, week chips and the mobile agenda show project names instead of codes.
- Client `ApiError.details` only carries field-validation arrays; object-shaped conflict details no longer crash form error handling.
- npm override pins `next`'s nested `postcss` to 8.5.34 (fixes GHSA-qx2v-qp2m-jg93 and related advisories; `npm audit --omit=dev` is clean).

### 2026-12-07 — Production-team simplification
- Scope reduced to four production roles: Project Manager, Production Manager, Production Coordinator and Project Coordinator.
- Navigation reduced to Schedule (Calendar, Projects, Team), Records (History) and Workspace (Quick start, Settings); calendar is the landing page.
- People route renamed from `/crew` to `/team`; all visible terminology now uses "team".
- Seed replaced with an empty-workspace bootstrap: roles, four designations, five skills, one admin login and defaults. No projects, people or assignments.
- Added `/guide` quick start and `QUICK_START.md`; refreshed this document and `DEVELOPERS_GUIDE.md`.

### 2026-12-07 — Feature completion, verification, docs
- Added `/admin`: Users (create/edit/deactivate), Roles & permissions (grouped editor), Taxonomy (departments/designations/skills add/remove), Audit log (filters + pagination).
- Added `/analytics` and `/settings`; completed `/assignments`, `/history`, `/calendar`, `/team`, `/projects` and detail pages.
- Added `scripts/reset.ts` (truncate + optional reseed) and `npm run db:reset`.
- Added Vitest config and 26 automated tests for conflicts, RBAC and immutable history; all passing.
- Fixed `/api/overview` and `/api/history` 500s: `historyColumns()` references history aliases (`prevEmployee`, `newEmployee`, `prevRole`, `newRole`), so both queries now left-join those aliases.
- Fixed `/admin` table hydration error: admin table now renders inside `<table>` within `TableShell`.
- Fixed production build: added npm override forcing `magic-string@0.30.21` under `@tailwindcss/node` to avoid ESM `require()` failure during CSS compilation.
- Verified production build, TypeScript, tests, browser smoke tests, RBAC denial and conflict enforcement.
- Replaced stale scaffold notes with this full technical context and refreshed `DEVELOPERS_GUIDE.md`.

### 2026-12-07 — Initial scaffold
- Created repository, installed dependencies, wrote 22-table Drizzle schema and dual-driver DB client with immutability triggers.
- Generated and applied `drizzle/0000_exotic_deadpool.sql`.
- Built auth, RBAC, all services, API routes, forms, shared components and all application pages.
- Seeded the original demo workspace (since removed in the production-team simplification).

---

## 14. Known Limitations / Next Steps

- **PGlite is single-process.** Don't run `scripts/seed.ts`/`reset.ts` while the dev server is running against the same directory; stop the server first or use `DATABASE_URL` for Postgres.
- **No realtime collaboration.** TanStack Query refetches; multi-user edits rely on `version` optimistic checks.
- **Notifications are in-app only** (no email/SMS transport configured).
- **PGlite is dev/demo only.** Use managed PostgreSQL for production and run `npm run db:migrate` during release.
- Possible next work: email digests, calendar two-way sync, editable project staffing templates, richer audit diff viewer, e2e Playwright coverage.
