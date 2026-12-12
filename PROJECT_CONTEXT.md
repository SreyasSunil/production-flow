# CrewFlow — Technical Context & Project Overview

> Living document. Update this file after every material change. It is the single source of truth for architecture, data model, implementation status, verification results and build notes.

**Last updated:** 2026-12-12 (2.3.0 — sheet-style board, crew photos, keyboard shortcuts)

---

## 1. Project Overview

**CrewFlow** (formerly ProductionFlow) is a crew scheduling and management app. It started as a scheduling calendar for production teams (Project Manager, Production Manager, Production Coordinator, Project Coordinator) and is growing into org-wide crew scheduling.

**Roadmap:** **M1 (2.0.0, done)** rename, Local/Demo/Live environments, first-run setup, admin password reset, My profile. **M2 (2.1.0, done)** branches, hierarchy levels, department job titles, crew types, documents and visas as *dates* plus a OneDrive link (no files or numbers stored), admin-defined visa types with expiry alerts, per-login department and branch scope. CrewFlow serves one organisation (multi-company dropped). **M3 (2.2.0, done)** crew status board with admin-defined board codes, trips (Travel page) and a visa day counter with a hard stop. **Visa module** (later) per-trip limits and detailed visa categories. **M4** demo data and spreadsheet import.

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
| `/profile` | My profile: name and email, change password, sign out other devices, my access |
| `/settings` | Notifications, workspace defaults, shortcuts |
| `/guide` | In-app quick start: add team, create production, schedule people |
| `/login` | Session login (redirects to `/setup` on an empty workspace) |
| `/setup` | First-run setup: creates the organisation and the first Super Admin; closed once any user exists |

The primary navigation is deliberately small: **Calendar**, **Projects**, **Team**, **History**, **Quick start** and **Settings**. Overview, assignments, analytics and administration remain available by URL and from the account menu for admins, but are not part of the day-to-day production-team flow.

All authenticated pages are client components inside the app shell. The server layout loads the session user; `AppShell` provides `SessionProvider`, sidebar, topbar, command palette and notifications.

### API routes (`src/app/api`)

- **Auth:** `auth/login`, `auth/logout`, `auth/me`, `auth/password`, `auth/sessions` (DELETE: sign out other devices), `auth/setup` (GET needed / POST first-run setup)
- **Projects:** CRUD, `archive`, `restore`, `duplicate`, `milestones`, milestone CRUD
- **Assignments:** list/create, `[id]` get/update/cancel, `[id]/replace`, `bulk`, `conflicts`
- **People:** employees CRUD, availability CRUD
- **Calendar:** range query, saved views CRUD
- **History:** list, filter options
- **Insights:** overview, analytics
- **Admin:** users, `users/[id]/password` (reset), role permissions, departments, designations, skills, workspace settings, audit log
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

**Dialect:** PostgreSQL. **Driver:** embedded PGlite (`./data/crewflow`) by default, `pg` when `DATABASE_URL` is set. Same schema, migration and triggers for both.

- Migrations: `drizzle/0000_exotic_deadpool.sql`, `drizzle/0001_pm_profile_documents_assets.sql`, `drizzle/0002_user_password_controls.sql`, `drizzle/0003_crew_records_and_visas.sql`, `drizzle/0004_drop_document_numbers.sql`, `drizzle/0005_board_legends_and_trips.sql`, `drizzle/0006_crew_photos.sql`
- Runner: `scripts/migrate.ts` (`npm run db:migrate`)
- Seed: `scripts/seed.ts` (`npm run db:seed`) — empty workspace bootstrap only (roles, a UAE branch, five hierarchy levels, four job titles, the default board codes, admin login, defaults; no projects, people or assignments)
- Reset: `scripts/reset.ts` (`npm run db:reset`, `--no-seed` supported)
- Sample data: `scripts/demo-data.ts` (`npm run db:demo`) adds 25 staff (Audio, Video, Lighting, IT, Automation), 10 mission-visa crew, 8 freelancers, KSA / Qatar / mission visa types and visas, 11 projects with board codes around December 2026 (three long ones, one in KSA and one in Qatar), bookings through the normal clash and visa checks, some approved leave and typed WH / OFF days. Sample people use `@demo.crewflow.test` emails; the script runs once per workspace and refuses Live. Stop the dev server first (the local database allows one program at a time).
- Setup: `npm run setup` = migrate + seed

### Tables (33)

1. `roles` — RBAC roles (key, name, rank, system flag)
2. `permissions` — atomic permission catalog
3. `role_permissions` — role ↔ permission
4. `users` — login accounts, optional crew link; `must_change_password` (temporary password set by an admin or seed) and `password_changed_at`; `all_departments` / `all_branches` (crew scope, default true)
5. `sessions` — hashed session tokens, expiry, IP/UA
6. `departments` — operational groups
7. `designations` — job titles (category, managerial flag, optional department — null means shared — and hierarchy level). A name is unique within its department, and among shared titles
8. `skills` — capability catalog
9. `employees` — crew profiles (status, capacity, timezone, colour, nationality, date of birth, emergency contact, branch, crew type: staff / freelancer / mission visa / other, and since 0006 an optional small photo: `photo` holds a 256 px square JPEG as a data URL, about 20 KB, and `photo_updated_at` versions its address)
10. `employee_skills` — team skill with level / experience
11. `employee_availability` — leave, travel, training, unavailable windows
12. `clients`
13. `venues`
14. `projects` — production record (status, priority, dates, archive, `board_code` for the status board, `country` — falls back to the venue's country)
15. `project_milestones` — load-in, setup, rehearsal, show, strike, load-out, custom
16. `project_staffing_requirements` — required headcount per designation
17. `project_assignments` — **core**: one row per employee × project × designation × date range
18. `assignment_change_events` — **immutable** before/after change history
19. `audit_logs` — **immutable** workspace audit trail
20. `notifications` — per-user notifications
21. `settings` — JSONB key/value workspace + user settings
22. `saved_calendar_views` — personal calendar configurations
23. `employee_documents` — Emirates ID, passport, labour card, licences and certificates: issue/expiry dates and a OneDrive link only (the `number` column was dropped in 0004)
24. `employee_assets` — company assets issued to a person (issued/returned dates, condition)
25. `branches` — offices / countries (name, code, country, time zone, colour, active). Migration 0003 creates "Main branch" only when crew already exist and moves them into it
26. `crew_levels` — admin-defined hierarchy (name, rank: lower is more senior). 0003 adds Director, Head, Supervisor, Coordinator, Crew
27. `visa_types` — admin visa rules (country, validity days, max stay, single/multiple entry, alert days, `allowed_days` in the country across all trips — null means not counted — and `stay_warn_days`, active)
28. `employee_visas` — visas a person holds (issued, expires, re-entry deadline, OneDrive link, notes)
29. `user_departments` — departments a scoped login looks after
30. `user_branches` — branches a scoped login looks after
31. `crew_legends` — status board codes (code, meaning, colour, category for the daily totals, `system_key` for the codes CrewFlow fills in itself: leave, training, unavailable, travel, arriving, return). 0005 adds WH, OFF, REST, SICK, LEAVE, VACATION, TRAINING, N/A, TRAVEL, ARRIVING, RETURN
32. `crew_day_status` — a code typed onto the board for one person on one day (unique per person and day); overrides what CrewFlow would show
33. `crew_trips` — time in another country: travel day, arrival, leaving, the visa used, the booking it follows (`auto_managed` until edited by hand) and any override reason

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

Permission catalog: `src/lib/permissions.ts` (7 groups, 29 keys). Only admins sign in; team members (PMs) have no logins. Roles are stored in the DB and editable at **Administration → Roles & permissions**. `syncRoles()` (`src/server/roles-sync.ts`) runs on every migrate and seed: it keeps the catalog and the three default roles in place, gives Super Admin every permission, and moves users still on a retired role to Higher Authority.

| Role | Scope |
|---|---|
| Super Admin | Everything. The only role with `admin.*` (users, roles & permissions, taxonomy, workspace settings, audit log) |
| Head of Department (`hod`) | The whole workflow: crew profiles, documents and assets, projects, allocations, replacements, conflict overrides, availability, the status board (`board.update`), trips (`travel.manage`), history, analytics and exports. No access control |
| Higher Authority | Read-only monitoring: projects, schedule, team, history, analytics and exports. Document numbers are masked |

- All three roles see every project. **Crew scope** (2.1.0): each login looks after "All" or a chosen list of departments and branches (Administration → Users). Super Admin always sees everything. Scope is enforced on the server (`src/server/scope.ts`): crew lists, profiles, documents, assets, visas, availability, allocations, lookups, search and the calendar only include crew in scope, and out-of-scope crew answer "Crew member not found."
- `employees.view_sensitive` controls whether OneDrive links on documents and visas are shown; without it the link is hidden ("File link hidden for your role"). Links are never written to the audit log. Document and visa numbers are not stored at all.
- **New keys on upgrade** (2.2.0): a permission with `since` is granted once to the default roles that include it, then recorded in the `roles.known_permission_keys` setting. If an admin later removes it from a role, it stays removed.
- Retired roles (management, project/production manager, production/project coordinator) are removed on migrate. The four job titles still exist as **designations** for team members.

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

- **Themes:** light and dark, with a toggle in the top bar (sun/moon) and a Light / Dark / System switch in the account menu. The choice is saved per browser (`pf_theme`), follows the OS when set to System, and is applied by a head script before first paint, so there is no white flash. Switching animates as a circle reveal from the button where supported.
- **How dark mode works:** pages use Tailwind's light classes; `src/app/theme-dark.css` re-points those colours under `html.dark` (inverted slate scale, translucent accent tints, lifted accent text, `bg-white` → card). Surfaces that are dark in both themes add `pf-dark-surface`. New code can also use `dark:` classes.
- **Palette:** unchanged — navy sidebar (`#0a0f1d`), indigo/violet accents. Dark canvas `#0b1220`, cards `#131c2e`, lines `#24324a`.
- **Glass:** cards, top bar, mobile nav, dialogs, menus and toasts are frosted (`pf-card`, `pf-glass`, `pf-glass-strong`) over a soft ambient gradient. They turn solid when the OS asks for reduced transparency.
- **Motion:** pages ease in on navigation; stat grids and team cards stagger in; team cards lift on hover; dialogs and menus animate in and out; buttons press down; skeletons shimmer; a thin progress bar runs along the top while a page loads. Everything is switched off under `prefers-reduced-motion`.
- **Splash:** on the first load of a browser session a schedule board fills with booking bars while the app starts (`Splash` in `src/components/brand.tsx`). It stays at least 0.8 s, fades out once the app is ready, and CSS removes it after 6 s even if scripts fail.
- **Branding (SR_):** a small "crafted by SR_" credit at the bottom of the sidebar (just the mark when collapsed) opens the About dialog (version, build date, author, stack). The login page and splash carry the same small credit, and the console prints a signature. The version and build date come from `package.json` at build time (`src/lib/app-info.ts`).
- **Skeleton loaders:** every page shows a placeholder shaped like its real layout (calendar rows with booking bars, project table, team cards, profile, history timeline, analytics charts, settings forms, notifications) from `src/components/skeletons.tsx`. Route `loading.tsx` files and the pages' own data-loading states use the same skeletons, so navigating shows one smooth placeholder. Each is announced to screen readers as loading.
- **Icons:** the sidebar logo is the favicon (`src/app/icon.svg`) and the phone home-screen icon (`src/app/apple-icon.tsx`); `src/app/manifest.ts` lets phones add the app to the home screen.
- **Accessibility:** "Skip to content" link, visible keyboard focus, `aria-current` on navigation, labelled icon buttons, `[` collapses the sidebar, slightly darker small grey text in light mode for contrast.
- Custom primitives: `button`, `card`, `input`, `controls` (Tabs, Switch, Checkbox, Progress, Avatar, Skeleton), `dialog`, `dropdown-menu`, `popover`, `badge`, `layout-bits` (PageHeader, StatCard, EmptyState, TableShell, Th/Td/Tr).
- Shared domain components: status chips, history timeline, assignment table, replace-team dialog, calendar views, charts, forms, export buttons.
- Shell: responsive sidebar + mobile bottom nav, global search palette (`⌘K`), notifications, account menu, create menu, keyboard shortcuts.

---

## 9. Seed Data

`scripts/seed.ts` bootstraps an **empty production-team workspace**. It intentionally creates no operational data:

- 3 login roles (Super Admin, Head of Department, Higher Authority) and the full permission catalog
- Management and Production departments
- 4 production designations: Project Manager, Production Manager, Production Coordinator, Project Coordinator
- 5 generic skills
- 1 admin login and the default workspace/notification settings (timezone Asia/Dubai, currency AED)
- Startup audit entry and onboarding notification

There are **0 employees, 0 projects, 0 assignments, 0 availability blocks and 0 saved views** after seeding.

The first admin is never a hard-coded account:

- **Seed:** set `SEED_ADMIN_EMAIL` (default `admin@example.com`), `SEED_ADMIN_PASSWORD` and `SEED_COMPANY_NAME` (default `CrewFlow Demo`). Without `SEED_ADMIN_PASSWORD` the seed generates a random password and prints it once in the terminal. The account must choose its own password at first sign-in.
- **No seed (Live):** the first visit to an empty workspace opens `/setup`, where the first person creates the organisation and becomes Super Admin. Setup closes for good once any user exists.

`scripts/seed.ts` and `scripts/reset.ts` refuse to run when `APP_ENV=live` (`scripts/env-guard.ts`).

`npm run db:reset` truncates every application table and restores this same empty workspace. Use it whenever you want to start over with real data.

---

## 10. Verification & Tests

```bash
npx tsc --noEmit     # clean
npm test             # 76 tests / 11 files, all passing
npm run build        # production build succeeds
```

Test files (`tests/`):

- `conflicts.test.ts` (8) — clean allocation, double-booking, cancelled rows ignored, leave, inactive team members, outside-window warning, edit exclusion, role mismatch.
- `authorization.test.ts` (12) — exactly three login roles, full super-admin catalog, `admin.*` kept to Super Admin, HOD runs the whole workflow, Higher Authority read-only with masked document numbers, department-wide roles, unique keys, project scoping, staffed vs managerial access, unknown project.
- `assignment-history.test.ts` (5) — event per mutation with original values retained, conflict block + authorized override, override permission rejection, DB-level immutability for both history tables.
- `team-and-analytics.test.ts` (4) — analytics month buckets span the selected window; deactivation refused while upcoming bookings exist and allowed once they are cancelled; inactive people with bookings in range still appear on the calendar.
- `employee-records.test.ts` (4) — document expiry classification, OneDrive link hiding and audit redaction, department expiry list (active people only, soonest first), asset return auditing and date validation.
- `crew-records.test.ts` (8) — branch and department scope on crew lists, out-of-scope crew treated as not found, visa due date (expiry vs re-entry) and per-type alert window, expiry auto-filled from validity, expiring visas respect scope, links kept out of the audit log, in-use branch / visa type can't be deleted, level reorder sorts crew by seniority, job title uniqueness per department.
- `travel-and-board.test.ts` (11) — booking abroad adds a trip on the right visa; days add up across trips with arrival and leaving days counted (KSA-1…KSA-6); low-days warning, hard stop past the allowance and manager override with reason; single-entry and expired visas refused; trips follow their booking until edited by hand and go when it is cancelled; trips respect crew scope; board priority (typed code over trip, job and leave) with the counter kept; two-month limit and scope on typing; default codes, protected automatic codes, in-use codes can't be deleted; new permissions granted once on upgrade.
- `crew-photos.test.ts` (9) — no photo until one is added; stored photo served with a versioned address on the profile, crew list and board (the board carries the link, never the picture); only small JPG / PNG / WebP accepted; crew scope applies; the picture never reaches the activity log; removing it brings initials back; shortcut list has unique page letters, documents the board keys, and stays quiet while typing.
- `roles-sync.test.ts` (1) — users on retired roles move to Higher Authority; re-running is safe.
- `passwords-and-setup.test.ts` (9) — change own password (wrong current, reuse, other sessions revoked), admin reset (temporary flag, sessions revoked, no self-reset, password never in audit), new users must change password, first-run setup once only, environment parsing and Live config checks.
- `env-guards.test.ts` (5) — seed/reset refuse on Live; Live refuses to start without a hosted database or with a placeholder secret; no built-in session secret on Live.

Tests use an isolated in-memory PGlite DB (`PGLITE_DATA_DIR=memory://`, `AUTH_SECRET` set in `vitest.config.ts`).

### Browser smoke test (dev server, Super Admin)

Verified with no console errors: login, calendar (Team/Week/Month/Timeline, first-run setup card, filters), projects list/detail, team list/detail, history, quick-start guide, settings, global search, add-team dialog, new-project dialog and new-assignment dialog. The add team → create production → schedule someone flow was completed end-to-end, then the database was reset to an empty workspace.

Verified RBAC end-to-end as a non-admin role: Administration nav hidden, `/admin` shows access-required state, `GET /api/admin` returns `403`.

Verified documents and assets end-to-end (1.1.0): an Emirates ID expiring in 43 days shows the status chip, profile banner, tab badge and the Team page renewal card; issuing an asset and marking it returned moves it to Returned.

Verified the 1.2.0 UI in light and dark mode on desktop and at 375 px: splash, theme toggle (top bar and account menu), About dialog with version and build date, console signature, glass cards and menus, no horizontal overflow, no console errors.

Verified 2.0.0 on a production build with an empty throwaway database: `/setup` creates the first admin and then returns `409` / redirects; Local badge; security headers present and `X-Powered-By` removed; admin creates a user with a generated temporary password, resets it, and the user is blocked (`403 password_change_required`) until they choose a new one; My profile rejects a wrong current password; sign out other devices; phone layout with no horizontal overflow.

Verified conflict enforcement end-to-end: `POST /api/assignments` for an already-booked team member returns `409` with human-readable overlap details.

---

## 11. Environment Variables

| Variable | Purpose | Default |
|---|---|---|
| `APP_ENV` | `local`, `demo` or `live`. Shows the environment badge; `live` enforces the checks below and blocks seed/reset | `local` |
| `AUTH_SECRET` | Secret used in session-token hashing. Required on Live: 32+ characters, not a placeholder | dev fallback (Local/Demo only) |
| `DATABASE_URL` | PostgreSQL connection string; empty = embedded PGlite. Required on Demo and Live | empty |
| `PGLITE_DATA_DIR` | Embedded DB directory, or `memory://` for tests | `./data/crewflow` |
| `DATABASE_POOL_MAX` | `pg` pool size | `10` |
| `SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD` / `SEED_COMPANY_NAME` | First admin and company created by `npm run db:seed` | `admin@example.com` / random, printed once / `CrewFlow Demo` |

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
- **Version every change:** bump `package.json` (and the lock file, e.g. `npm version 1.3.0 --no-git-tag-version`) — minor for features, patch for fixes — and start the change-log entry with the version.

---

## 13. Build Notes & Change Log

Entries from 1.1.0 onward start with the app version (see Conventions).

### 2.3.0 — 2026-12-12 — Sheet-style board, crew photos, keyboard shortcuts, full screen
- **People as columns now looks like the attendance sheet**: one narrow column (64 px) per person with their photo on top, a job title band, the name and a crew type tag (Staff, Mission, Freelance), then one short row per day. About three times as many people fit on screen.
- **Full screen board**: a Full screen button (or **z**) covers the menu and top bar with the board, drops the page description and lets the grid use all the height left, in both layouts. It also asks the browser for real full screen on the whole page (not just the board), so dialogs and toasts, which open outside the board, still show. Esc first clears a selection, then leaves; leaving the browser's full screen leaves the board's too. If the browser refuses (some phones), the board still fills the window. Day totals stay pinned on the right; the board now loads 100 people per page.
- **Crew photos**: hover the picture on a crew profile and click to add or change it (Remove asks first). The picture is cropped to a square and shrunk to 256 px in the browser before upload (about 20 KB), stored in the database and served from `/api/employees/<id>/photo?v=<time>` with long private caching, so lists and the board only carry the link. It shows on the board, the Crew list and the profile. Needs `employees.update` to change and respects crew scope; the picture is never written to the activity log.
- **Keyboard shortcuts**: press **?** anywhere for the list (also in the account menu and Settings). **g** then a letter jumps to a page (c Calendar, b Status board, p Projects, r Crew, t Travel, h History, s Settings, a Administration, m My profile), only for pages the person can open. On the Status board: arrow keys move the picked day (Shift stretches it), **1–9** set the numbered code (numbers show on the code buttons), **Del** clears typed codes, **,** and **.** change month, **t** goes back to this month, **l** switches the layout, **f** jumps to the crew search and **z** turns full screen on or off. Shortcuts never fire while typing in a box or when a dialog is open. All shortcuts live in `src/lib/shortcuts.ts`, which feeds the help dialog and Settings.
- Migration `0006_crew_photos.sql` adds `employees.photo` and `employees.photo_updated_at`; it runs on the next start.
- Tests: 76 across 11 files (new `crew-photos.test.ts`).

### 2.2.0 — 2026-12-12 — Status board, travel and visa days (M3)
- **Status board** (Schedule → Status board): one cell per person per day for a month. Jobs fill in with the project's **board code** (or its project code), approved leave and training with their codes, and trips with TRAVEL / ARRIVING / RETURN. Anyone with `board.update` clicks a day (shift-click for a range or several people) and types a code such as WH or OFF, with an optional note; a typed code wins, and "Clear typed code" brings CrewFlow's value back. Daily totals per category (on a job, warehouse, travelling, off, leave, sick, nothing planned) count everyone matching the filters. They show as small chips (only categories with anyone in them; hover for every number) in one row pinned to the bottom of the rows layout, or one column pinned to the right of the sheet layout, so they stay in view with hundreds of crew. Layout switches between people as rows and people as columns (like the old sheet); the choice is remembered per browser.
- **Board codes** (Administration → Crew setup): add, rename, recolour, reorder and switch off codes, and choose what each counts as. Codes CrewFlow fills in itself can be renamed but not deleted or switched off; a code already on the board can only be switched off.
- **Trips and the Travel page** (People → Travel): booking someone on a job in another country (project country, or the venue's) adds a trip automatically, linked to the visa valid on arrival. The trip moves with the booking and is removed if the booking is cancelled, until someone edits it by hand. Trips can also be added by hand, with an optional travel day before arrival. The page lists current, upcoming and past trips and warns about arrivals and departures in the next 14 days and visas running out of days. Needs a country on each branch; the page says which branches have none.
- **Visa day counter**: visa types get "Days allowed in the country" (total across trips, e.g. 90) and "Warn when this many days are left". Every day of a trip counts, arrival and leaving days included, and the count carries on across trips on the same visa (KSA-1…KSA-4, then KSA-5… on the next trip); a new visa starts again at 1. Shown on the board under each code, on the Travel page and on the Visas tab ("34 of 90 days"). Going past the allowance, a single-entry visa already used, a trip outside the visa's dates or no visa at all **blocks** the booking or trip; a manager with the override permission can approve it with a written reason. Nearing the limit warns.
- **Projects** get a board code and a country. Picking a venue fills in its country.
- **Sample data** (`npm run db:demo`): 43 sample crew across five departments (staff, mission visa, freelancers), 11 projects with board codes and their bookings, visas, leave and WH / OFF days, for trying the board at a realistic size.
- **Edit forms no longer reset fields they didn't send.** Zod 4 applies `.default()` inside `.partial()`, so a partial edit could silently put an "In use" switch or warning days back to their defaults. Edit routes now use `parsePatch()`, which keeps only the fields in the request.
- New permissions `board.update` and `travel.manage` (HOD and Super Admin; existing HOD roles get them once on upgrade).
- New API: `/api/board`, `/api/board/cells`, `/api/admin/legends` (+ `/order`), `/api/trips`, `/api/trips/[id]`, `/api/trips/preview`, `/api/trips/alerts`.
- Migration `0005_board_legends_and_trips.sql` runs on the next start.
- Tests: 67 across 10 files (new `travel-and-board.test.ts`).

### 2.1.0 — 2026-12-11 — Branches, levels, visas and crew scope (M2)
- **Team is now Crew** in the navigation, pages, dialogs and messages.
- **Branches** (Administration → Crew setup): every crew member belongs to one. Branches with crew can only be switched off. A company with one branch has it picked automatically in the crew form.
- **Hierarchy levels**: the admin adds levels and moves them up or down. Job titles sit on a level, and crew lists sort most senior first.
- **Job titles per department**: a title belongs to one department or to all. The crew form only offers titles for the chosen department. Titles can now be edited (Administration → Departments & titles).
- **Crew type**: staff, freelancer, mission visa or other, shown on cards and filterable.
- **Visas**: admin-defined visa types (country, validity, max stay, single or multiple entry, warning days). A crew member can hold several visas with issue, expiry and re-entry dates and a OneDrive link; a blank expiry is filled from the type's validity. The new Visas tab, a profile banner and a "Visas needing attention" card on the Crew page warn before the expiry or re-entry deadline, whichever comes first.
- **Documents keep only dates and a OneDrive link.** Document numbers were removed and the column dropped (migration 0004). New visas go on the Visas tab; old visa documents stay readable and editable.
- **Crew scope per login**: admins choose which departments and branches each login looks after (or All). Enforced on the server for crew, documents, visas, assets, availability, allocations, lookups, search and the calendar. Existing logins default to All.
- New API: `/api/admin/branches`, `/api/admin/levels` (+ `/order`), `/api/admin/visa-types`, `/api/employees/[id]/visas`, `/api/visas/[id]`, `/api/visas/expiring`. Crew list filters: `branchId`, `levelId`, `crewType`.
- Migrations `0003_crew_records_and_visas.sql` and `0004_drop_document_numbers.sql` run on the next start (the app migrates itself on boot).
- Tests: 56 across 9 files (new `crew-records.test.ts`).

### 2.0.0 — 2026-12-11 — CrewFlow: rename, environments and password controls (M1)
- Renamed ProductionFlow to **CrewFlow** everywhere (app name, manifest, exports, ICS ids, package name); no company branding in the product. Existing local databases keep working: set `PGLITE_DATA_DIR` to the old directory.
- Page titles, empty states, the onboarding notification and permission labels now use crew and project wording ("Crew Calendar", "Crew", "New project") instead of "Production Calendar" / "Production team" / "production". Real job titles (Production Manager, Production Coordinator) and the "In Production" status are unchanged.
- **Environments:** `APP_ENV` = local / demo / live (`src/lib/env.ts`). Local and Demo show a badge in the top bar, login and setup pages, and Demo prefixes the tab title. Live refuses to start without `DATABASE_URL` and a real `AUTH_SECRET` (`src/server/config.ts`), and seed/reset refuse to run (`scripts/env-guard.ts`). See `ENVIRONMENTS.md`.
- **Security headers:** X-Frame-Options DENY, nosniff, Referrer-Policy, Permissions-Policy, HSTS; `X-Powered-By` removed.
- **First-run setup** (`/setup`): an empty workspace asks the first person for the organisation name and their own admin login. Serialised with an advisory lock and closed once any user exists.
- **Seed** no longer contains a fixed admin password: `SEED_ADMIN_*` variables or a random password printed once.
- **Admin password reset** (Administration → Users → key icon): generated temporary password, copy button, "ask them to choose their own" and "sign them out everywhere" options. Admins can't reset their own (they use My profile). New users get a temporary password by default and see a "Temporary password" tag.
- **Forced password change:** users with a temporary password see only a "Choose a new password" screen; every other API call returns `403 password_change_required`.
- **My profile** (`/profile`, account menu → "My profile & password"): details, change password (signs out other devices), sign out of other devices, and your role. Settings now holds only preferences and workspace defaults.
- Password rules: 10+ characters with a letter and a number, shown as a live checklist. The old `changePassword` service, which didn't sign out other sessions, was replaced.
- Migration `0002_user_password_controls.sql` adds `users.must_change_password` and `users.password_changed_at`.
- Tests: 48 across 8 files (new `passwords-and-setup.test.ts` and `env-guards.test.ts`).

### 1.3.0 — 2026-12-08 — Skeleton loaders, favicon, load-time check
- Page-shaped skeleton loaders for calendar, projects, team, team member, project, history, analytics, overview, settings, admin and notifications, plus matching route `loading.tsx` files (`src/components/skeletons.tsx`). Spinner/"Loading…" placeholders removed; a broken `pf-spin` reference on Analytics fixed.
- The page-enter animation now ends with no transform, so fixed elements inside pages (such as the top progress bar) position against the window.
- Favicon, phone home-screen icon and web manifest using the app logo.
- Splash minimum shortened from 1.1 s to 0.8 s (pages are ready long before that).
- Measured on a production build (local): server response 26–77 ms; first paint ~100–180 ms; full content including data 160–250 ms on a cold load; in-app navigation shows the skeleton within ~30 ms and real content within 65–150 ms; layout shift ≤ 0.007; no long tasks (>50 ms) on any page; API calls 12–91 ms. A theme switch costs ~25–60 ms of style work once per click. Numbers will be higher over a mobile network and with a hosted database.

### 1.2.0 — 2026-12-08 — Dark mode, glass UI, motion, splash and branding
- Light and dark themes with a top-bar toggle and a Light / Dark / System switch in the account menu; no flash on load (`src/components/theme.tsx`, `src/app/theme-dark.css`).
- Glass surfaces over a soft ambient background; dialogs, menus and popovers now animate in and out (their open animations previously never ran because the classes weren't Tailwind utilities).
- Page transitions, staggered stat grids and team cards, hover lift, button press feedback, shimmering skeletons and a top progress bar while pages load. All respect reduced motion.
- Animated startup splash: a schedule board filling with bookings, shown once per browser session.
- SR_ branding: "crafted by SR_" credit in the sidebar opening an About dialog (version, build date, author, stack), a small credit on the login page and splash, and a console signature. Version and build date are injected from `package.json` in `next.config.ts`.
- Accessibility: skip link, focus outlines, `aria-current`, labelled icon buttons, `[` to collapse the sidebar, better small-text contrast in light mode. The sidebar no longer shows a scrollbar on short screens (it fades instead).
- Versioning rule adopted: 1.0.0 → 1.2.0 (1.1.0 covers roles, PM profiles and performance).

### 1.1.0 — 2026-12-08 — Login roles, PM profiles, documents and assets
- Login roles reduced to Super Admin (access control), Head of Department (runs crew, projects, allocations, replacements and reporting) and Higher Authority (read-only monitoring). Migrate retires the old roles and moves their users to Higher Authority (`src/server/roles-sync.ts`).
- Team profiles gain nationality, date of birth and emergency contact; Notes is now **Remarks**.
- New **Documents** tab: Emirates ID, visa, passport, labour card, driving licence and certificates with issue/expiry dates. Anything expired or expiring within 60 days shows a banner on the profile, a badge on the tab and a department-wide **Documents needing renewal** card on the Team page (`GET /api/documents/expiring`).
- New **Assets** tab: company items issued to a person, with Mark returned and a list of returned items.
- New permission `employees.view_sensitive` (document numbers in full). Defaults changed to Asia/Dubai and AED.
- Migration `0001_pm_profile_documents_assets.sql` adds `employee_documents`, `employee_assets` and the new employee columns.

### 1.1.0 — 2026-12-08 — Performance
- Measured: in production every page (HTML + data) loads in ~80–150 ms with ~200 KB gzipped JS; warm API calls take 12–27 ms. The slowness seen locally was development mode (per-route compile on first visit, 3.7 MB unminified JS).
- Recharts now loads on demand via `src/components/charts-lazy.tsx` (`next/dynamic`, `ssr: false`): Analytics 303 → 159 kB and Overview 302 → 158 kB first-load JS.
- Added `src/app/(app)/loading.tsx`: an instant skeleton on navigation, which also lets Next prefetch the shell for sidebar links.
- `npm run dev` now uses Turbopack (`next dev --turbopack`); per-page first compile dropped from ~3–5 s to ~1.2 s. `npm run dev:webpack` keeps the old dev server.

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
- **PGlite is local only.** Demo and Live require managed PostgreSQL (`DATABASE_URL`); run `npm run db:migrate` during release.
- **Crew scope doesn't cover everything yet.** Analytics, the overview numbers, exports and project staffing lists still count all crew. Scope covers crew records, visas, documents, assets, availability, allocations, lookups, search and the calendar.
- **Visa module (later).** Visa types only carry a total of allowed days. Per-trip limits (e.g. 30 days per entry), visa categories with their own entry rules and the full visa history per person need their own module.
- **The visa counter needs branch countries.** Automatic trips only appear when the person's branch has a country and the job's country (or venue's) is different.
- **Trips aren't drawn on the Crew Calendar.** The status board is the day-by-day view of travel and visa days.
- Crew don't sign in (planned for a later milestone).
- Possible next work: email digests, calendar two-way sync, editable project staffing templates, richer audit diff viewer, e2e Playwright coverage.
