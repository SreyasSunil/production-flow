# CrewFlow — Quick Start

A simple scheduling calendar for a production team: **Project Manager**, **Production Manager**, **Production Coordinator** and **Project Coordinator**.

The workspace starts empty on purpose. No demo projects, no demo people, no demo bookings.

---

## 1. Sign in

Open `http://localhost:3000`.

- **Brand-new workspace:** you'll see **Set up your workspace**. Enter your organisation, your name, email and a password. You become the administrator.
- **Seeded workspace:** sign in with the admin email and password from your `.env` (`SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD`), or the password the seed printed. You'll be asked to choose your own.

Change your password any time from the account menu → **My profile & password**. An administrator can reset anyone else's password from **Administration → Users** (key icon).

---

## 2. Add your crew

First, an administrator opens **Administration → Crew setup** and adds your **branches** (e.g. UAE, KSA, Qatar), checks the **hierarchy levels** (most senior at the top) and adds your **visa types**.

1. Open **Crew** in the sidebar.
2. Click **Add crew member**.
3. Enter their name and email, then choose the **department**, **job title**, **branch** and **crew type** (staff, freelancer, mission visa or other).
4. Save.

Add as many people as you need. Only the four production roles are available:

| Designation | Use it for |
|---|---|
| Project Manager | Owns the project, dates and budget. |
| Production Manager | Runs production staffing and scheduling. |
| Production Coordinator | Maintains the schedule and availability. |
| Project Coordinator | Coordinates assigned projects with the team. |

The same people can also be given a login later from **Administration → Users** (admin only).

---

## 3. Create a production

1. Open **Projects**.
2. Click **New project**.
3. Give it a name, start date, end date and status.
4. Save.

A project is simply a timeline that people can be scheduled onto. Client, venue and budget details are optional.

---

## 4. Schedule someone

1. Open **Calendar**. The default **Team** view lists every person and their bookings for the week.
2. Click **Schedule someone**.
3. Choose the project, the person and the dates.
4. Save.

The form checks leave and existing bookings before it saves. If there is a clash, it explains the problem instead of silently double-booking the person.

---

## Everyday use

| Task | How |
|---|---|
| See who is busy | Calendar → **Team** view |
| See a wider timeline | Switch to **Week**, **Month** or **Timeline** |
| Move a booking | Drag the coloured bar to new dates |
| Extend a booking | Drag the right edge of the bar |
| Filter the calendar | Use **Filters** for project, person, designation or status |
| Save a common view | **Views → Save current view** |
| Review changes | **History** — every change is permanent and attributed |
| Add leave or travel | Open the person from **Team**, then **Availability** |

## Who signs in

Crew members do not have logins. Three admin roles do:

- **Super Admin** — everything, and the only role that manages users, roles and workspace settings.
- **Head of Department** — creates and manages crew, projects, allocations and replacements, records documents and assets, and monitors utilisation.
- **Higher Authority** — read-only view of the schedule, crew, history and reports. OneDrive links to ID and visa scans are hidden.

Each login can be limited to some departments and branches (**Administration → Users → edit → Departments / Branches they look after**). They then only see and schedule crew there. Super Admins always see everyone.

Job titles live in **Administration → Departments & titles**. Each belongs to one department (or all) and sits on a hierarchy level, which sets the order crew are listed in.

## Documents and assets

Open a person from **Crew**:

- **Visas** — add each visa they hold: type, issue date, expiry, an optional re-entry deadline and the OneDrive link. Leave the expiry blank to have it worked out from the visa type. Each visa type sets how many days ahead you're warned; anything due shows on the profile and in **Visas needing attention** on the Crew page.
- **Documents** — record Emirates ID, passport, labour card, licences and certificates with their dates and a OneDrive link. CrewFlow never stores document numbers or files. Anything expired or expiring within 60 days is flagged on the profile and in **Documents needing renewal** on the Crew page.
- **Assets** — record company items issued to them and use **Mark returned** when they hand them back.

Permissions are enforced on the server, not just hidden in the interface.

---

## Starting over

Stop the dev server before touching the database (the embedded database is single-process).

```powershell
npm run db:reset
```

This clears every project, person and booking, then restores the empty workspace, the four designations and the seed admin login (see step 1).

---

## Need more detail?

- **In-app guide:** `/guide`
- **Architecture and schema:** `PROJECT_CONTEXT.md`
- **Developer setup:** `DEVELOPERS_GUIDE.md`
