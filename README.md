# RemCheck

RemCheck (remote check-in) is a work-from-home attendance system. Employees check in and out from their phone with a selfie and their location, and the server records the time. HR and IT admins maintain employee master data and see the attendance: photos, a map, late and short-hours flags, overtime on days off, and a CSV export. Recorded attendance can't be edited directly. A wrong record is fixed only through a correction request that one HR admin and one IT admin, two different people, both approve, and every change leaves a revision trail. Employees request leave from the app, and only HR approves it.

The backend is NestJS microservices behind an HTTP gateway, on MySQL. The frontend is React with Tailwind and shadcn/ui. The UI copy is in Bahasa Indonesia; the code, API and commits are in English.

## Quick start

Requirements: Docker with Compose v2.

```sh
docker compose up --build
```

On first start, the services wait for MySQL and run their migrations, then a one-shot `seed` container fills the empty database. Then:

- App: <http://localhost:8080>
- API docs (Swagger): <http://localhost:8080/api/docs>

Every seeded account uses the password **`Password123!`**.

| Email                  | Name           | Role     | Notes                                    |
| ---------------------- | -------------- | -------- | ---------------------------------------- |
| `hr1@remcheck.test`    | Sari Wulandari | HR admin |                                          |
| `hr2@remcheck.test`    | Agus Setiawan  | HR admin | location not required                    |
| `it1@remcheck.test`    | Rizky Pratama  | IT admin | can also manage accounts                 |
| `it2@remcheck.test`    | Dewi Lestari   | IT admin | flexible schedule                        |
| `budi@remcheck.test`   | Budi Santoso   | Employee | regular schedule                         |
| `dimas@remcheck.test`  | Dimas Saputra  | Employee | flexible schedule, location not required |
| `eka@remcheck.test`    | Eka Putri      | Employee | part-time schedule                       |
| `hendra@remcheck.test` | Hendra Wijaya  | Employee | custom schedule                          |

There are 17 people in all; the rest are listed in `backend/apps/seed/src/data.ts`. The seed covers two weeks of attendance: on-time, late, short-hours and missing check-out days, weekend overtime, one corrected record and one pending correction. It also includes upcoming holidays and three leave requests: one approved and running today, one waiting for HR and one rejected.

### Stopping

```sh
docker compose stop          # pause the containers; `docker compose start` resumes them
docker compose down          # remove the containers; data and photos are kept
docker compose down -v       # remove the containers and the database and photo volumes
```

If you started it with `docker compose up` in the foreground, press `Ctrl+C` first, then run one of the commands above.

To reset to a fresh seed: `docker compose down -v && docker compose up --build`.

## How the brief is met

| Criterion                                               | Where                                                                                                                                                                                                                                            |
| ------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Proper database structure                               | Each service owns its own schema (`auth_db`, `employee_db`, `attendance_db`) with TypeORM entities and explicit migrations; there are no cross-schema joins. See [Data model](#data-model).                                                      |
| Connecting to a database                                | `backend/libs/common/src/database.ts`. Connection settings come from env; migrations run on start and `synchronize` is off.                                                                                                                      |
| Microservices API                                       | `gateway` (HTTP) talks to `auth`, `employee` and `attendance` over Nest TCP transport. Message names and payload types are shared in `backend/libs/contracts`.                                                                                   |
| Full CRUD through the API                               | Employees, departments, positions, work schedules and holidays: `GET/POST/PATCH/DELETE /api/{employees,departments,positions,work-schedules,holidays}`.                                                                                          |
| React pages calling the API with custom components      | `frontend/src/features/*`. The custom components are in `frontend/src/components`: `TodayCard`, `CameraCapture`, `LocationCapture`, `AttendanceMap`, `DataTable`, `StatusBadge`, `TimeWindowInput` and `ApprovalTimeline`.                       |
| Use case 1: WFH check-in with time and photo            | `/absen` in the app; `POST /api/attendance/me/check-in` and `/check-out` (multipart: photo, lat, lng, accuracy).                                                                                                                                 |
| Use case 2: HR maintains employees and views attendance | `/admin/karyawan` (add, edit, remove) and `/admin/absensi` in the app, plus `/admin/data-karyawan` for each employee's attendance by month and day; `/api/employees` and `GET /api/attendance` (read-only, with filters, detail and CSV export). |

## Architecture

```
browser ──HTTP──▶ web (nginx: static React build, proxies /api)
                   │
                   ▼
               gateway (NestJS HTTP, JWT guard, role guard, Swagger)
              ┌────┼──────────────┐
           TCP│    │TCP           │TCP
              ▼    ▼              ▼
            auth  employee     attendance ──▶ photo volume
              │    │              │
              ▼    ▼              ▼
          auth_db employee_db attendance_db   (three schemas, one MySQL instance)
```

- **Gateway**
  - It is the only HTTP surface.
  - It verifies JWTs, enforces roles and validates request bodies.
  - It maps service errors to one JSON shape: `{ statusCode, code, message, details? }`. The `code` is stable, and the frontend maps it to Indonesian copy.
  - It owns no data.
- **Services**
  - They listen on TCP on an internal Docker network that the gateway and MySQL share with them and nginx is not on.
  - Every message to a service is signed with `INTERNAL_KEY` (HMAC-SHA256 over the pattern, the time and the body). A service refuses a message that is unsigned, altered, older than 30 seconds or already seen, so the actor a message carries can only come from the gateway or another service.
  - Each owns its own schema.
  - When one needs another's data, it asks by message. For example, attendance asks employee for the effective schedule at check-in.
- **Photos**
  - The browser resizes each photo to a 1280 px maximum edge and re-encodes it as JPEG before upload.
  - The gateway caps uploads at 2 MB; the attendance service checks the magic bytes (JPEG, PNG or WebP) before writing anything.
  - Attendance stores the files on a volume.
  - Photos are served only through the gateway, to the owner or an admin.
- **Sessions**
  - A 15-minute access token is held in memory.
  - A rotating refresh token lives in an `httpOnly`, `SameSite=Strict` cookie scoped to `/api/auth`.
  - A password set by HR or IT must be changed at first login. Until then the access token is marked, and the gateway refuses every route except the user's own profile and the password change.
  - Changing a password ends every other session and starts a fresh one.

## Data model

Tables use UUID `id`s and `created_at`/`updated_at`, except the append-only `refresh_tokens` and `attendance_revisions`, which keep only their creation time.

The column types are dialect-neutral:

- Enums are `VARCHAR` columns validated in code.
- Times of day are `SMALLINT` minutes after midnight.
- Timestamps are stored in UTC.

**auth_db**

- `users`: email, bcrypt hash, role (`EMPLOYEE`, `HR_ADMIN` or `IT_ADMIN`), locked and must-change-password flags, and the linked `employee_id`.
- `refresh_tokens`: stores token hashes only. Tokens rotate on every use and are revoked on logout, lock or delete.
- `audit_logs`: one row per change or sign-in attempt, with the actor's name, email and role copied at the time. Rows are only ever added.

**employee_db**

- `departments`, `positions` and `work_schedules`.
- `employees` (soft delete). Each employee has either a named schedule or the four custom schedule fields, and a `location_required` flag.

**attendance_db**

- `attendances`
  - One row per employee per WIB day.
  - Holds the check-in and check-out evidence: time, photo, lat, lng and accuracy.
  - Holds the day type and a snapshot of the schedule taken at check-in.
  - Holds the late, short-hours and corrected flags.
  - Holds the overtime review.
- `holidays`.
- `corrections`: the proposed times, the reason, each side's approval or the rejection, and when it was applied.
- `attendance_revisions`: one row per field a correction changed, with the old and new values.
- `leave_requests`: the type, the date range, the working days it covers, the reason, and HR's decision.

## Attendance rules

All business time is WIB (UTC+7). The client never sends a timestamp. A schedule is a window `[S, E]`, a minimum number of working hours `M` and a tolerance `T`.

- **Day type** is fixed at check-in:
  - `HOLIDAY` if the date is a holiday
  - otherwise `WEEKEND` on Saturday or Sunday
  - otherwise `WORKDAY`
- **Late** applies to workdays only: check-in after `(E − M) + T`, the last start that still fits `M` hours plus tolerance.
- **Short hours** applies to workdays only: check-out minus `max(check-in, S)` is less than `M`. Checking in before `S` is allowed but doesn't add hours; checking out after `E` is fine.
- **Missing check-out** is worked out when the record is read, never stored, so a correction clears it.
- **Days off**: work on a weekend or holiday is never late or short. It becomes overtime that an admin approves or rejects.
- **Evidence**: a photo is required for both check-in and check-out. Location is always requested. If the employee's account requires location, the action is blocked without it; otherwise the record shows "Lokasi tidak tersedia".

Worked example with `S` = 07:00, `E` = 18:00, `M` = 3 h, `T` = 15 m. The latest on-time start is 15:15.

| Check-in | Check-out | Result                 |
| -------- | --------- | ---------------------- |
| 15:00    | 18:15     | on time                |
| 15:10    | —         | on time                |
| 15:20    | —         | late                   |
| 09:00    | 11:00     | short hours            |
| 06:30    | —         | hours count from 07:00 |

The rules are one pure module, `backend/libs/common/src/attendance-rules.ts`, with the most heavily tested code in the repo.

## Corrections

Corrections enforce a two-person rule:

1. **Request**
   - An employee asks for a correction on their own record from _Riwayat_.
   - An admin can open one on someone else's record from the attendance detail. Opening it counts as that admin's own side's approval.
   - Only records from the last 30 days can be corrected.
   - Only times change. Photos and locations never do.
2. **Approval**: one HR admin and one IT admin must approve, and they must be two different people. Neither may be the employee the record belongs to. Roles are checked again when the correction is applied.
3. **Apply**: the second approval applies the change in one transaction. It updates the times, recomputes late and short hours from the snapshot, marks the record _Dikoreksi_, and writes one revision row per changed field.
4. **Reject**: either side can reject with a note, and nothing changes.

A record can have only one open correction at a time. The state machine is in `backend/apps/attendance/src/corrections/correction-approval.ts`.

## Leave

Employees request leave from _Cuti_. There are three types: _cuti tahunan_ (annual), _sakit_ (sick) and _izin_ (personal).

- **Days**: a request counts working days only. Weekends and holidays in the range are skipped, and a range with no working day is refused.
- **Allowance**: each employee has their own annual allowance in working days, set by an admin on the employee form or from the employee's page in _Data karyawan_ (0 to 60, default 12). Approved and waiting requests both count against it, so the balance can't be spent twice. Sick and personal leave don't use it.
- **Limits**: a request stays inside one calendar year, covers at most 31 days, and may start up to 30 days back so sick leave can be filed afterwards. It may not overlap the employee's other waiting or approved leave, or a day they already checked in.
- **Decision**: only HR admins approve or reject, never their own leave. A rejection needs a note. IT admins can see the requests but not decide them.
- **Effect**: on a day of approved leave check-in is closed, the dashboard lists the employee under _Sedang cuti_ instead of _Belum absen masuk_, and the check-in screen says so.
- **Withdrawing**: the employee can withdraw a waiting request, or approved leave that hasn't started yet. Once leave has started it stands.

The rules are in `backend/apps/attendance/src/leave/leave-rules.ts`.

## Yearly report

_Laporan tahunan_ gives HR and IT admins one row per employee for a chosen year, filterable by department. Opening a row shows the year month by month, and _Unduh CSV_ exports the totals.

- **Hari kerja**: weekdays that aren't holidays, from the employee's hire date (or 1 January) to today (or 31 December), and up to the day they were removed if they left.
- **Hadir, terlambat, kurang jam, belum absen pulang**: counted from attendance on working days. Weekend and holiday work shows under _lembur_ once HR approves it.
- **Cuti, sakit, izin**: approved leave, in working days.
- **Alpa**: past working days with neither attendance nor approved leave. Today never counts as alpa, since the employee may still check in.

The counting is in `backend/apps/attendance/src/reports/yearly-tally.ts`.

## Employee records

_Data karyawan_ opens one employee for HR and IT admins: the profile, the year month by month (the yearly report narrowed to that person) and any month day by day. Each day is present, on leave, alpa, a weekend or holiday, or outside the employee's time here, and a present day links to its attendance detail. The day labels come from `backend/apps/attendance/src/reports/employee-month.ts`, which follows the yearly counting.

## Audit log

_Log audit_ is for IT admins only. It lists every call that changes data, every sign-in attempt and every refused action, newest first: when (WIB), who, what, which record, the outcome with its reason, and the client IP. It can be filtered by date, person, action and outcome. Reads are not logged, and passwords, tokens and photos never reach the log.

The gateway does the recording, so no feature can forget it:

- Each changing route carries an `@Audit('<action>')` tag, or `@Audit(null)` to opt out on purpose (token refresh and sign-out). A unit test fails when a route has neither.
- An interceptor records successes. The error filter records refusals, including those a guard turned away, such as an HR admin trying to lock an account.
- Entries go to the auth service, which keeps them in `audit_logs`. There is no route that edits or deletes an entry, and reading them checks the stored role again, like the accounts screen.

## Security

- **Passwords**
  - Stored as bcrypt hashes (cost 12).
  - An unknown email takes as long to reject as a wrong password, so sign-in does not reveal which emails exist.
  - New passwords are 8 to 72 bytes. bcrypt ignores everything past 72 bytes, so a longer one is refused instead of being cut short silently.
- **Sign-in limits**
  - One address may try 10 times a minute.
  - After 10 wrong passwords for one account within 15 minutes, that account cannot sign in for the rest of the 15 minutes, from any address. The count comes from the audit log.
- **Tokens**
  - Access tokens are HS256 JWTs, signed with `JWT_SECRET`. A secret shorter than 32 characters stops the service from starting.
  - Refresh tokens are stored only as hashes and rotate on every use. Using one that was already used ends all of that user's sessions, because it means the token was copied. Tabs of one browser share the cookie, so they take turns to refresh (Web Locks) and never send a token another tab has just rotated.
- **Requests**
  - Bodies are validated, and unknown fields are refused.
  - Every query is parameterised. `%` and `_` typed into a search box are matched literally.
  - People can only open their own attendance, photos, leave and corrections. Another person's record answers 404, as if it did not exist.
  - CSV exports neutralise cells that a spreadsheet would run as a formula.
- **Web**
  - nginx sends a Content Security Policy that allows only the app's own scripts, plus OpenStreetMap tiles for the maps.
  - It also sends `X-Frame-Options: DENY`, `nosniff`, a Referrer-Policy and a Permissions-Policy that allows the camera and location to this site only.
  - Neither nginx nor Express reveals its version.
- **Containers**
  - Every service runs as a non-root user with its own database account.
  - Only port 8080 is published.
  - The development database listens on `127.0.0.1:3307` only.

Known limits:

- An access token stays valid for up to 15 minutes after its user is locked or loses a role. Account management is the exception: it checks the stored role on every call.
- The gateway and the services share one `INTERNAL_KEY`, so a service that is taken over can pose as any user to the others. Their traffic is not encrypted, so anyone who can read the internal network sees it.
- Web Locks need a secure context (HTTPS or localhost). Over plain http each tab refreshes on its own, and two tabs refreshing at the same moment can end the session.
- Swagger at `/api/docs` is open to anyone who can reach the site.
- Anyone who knows an email can pause that account's sign-in for 15 minutes on purpose, by entering wrong passwords.

## Roles

|                                                                      | Employee | HR admin | IT admin |
| -------------------------------------------------------------------- | :------: | :------: | :------: |
| Check in and out, see own history, request a correction              |    ✓     |    ✓     |    ✓     |
| Request and withdraw own leave                                       |    ✓     |    ✓     |    ✓     |
| Employees and master data CRUD, view all attendance, review overtime |          |    ✓     |    ✓     |
| Employee records, the yearly report and its CSV export               |          |    ✓     |    ✓     |
| Approve the HR side of a correction                                  |          |    ✓     |          |
| Approve the IT side of a correction                                  |          |          |    ✓     |
| Approve or reject leave                                              |          |    ✓     |          |
| Accounts: reset password, lock, change role                          |          |          |    ✓     |
| Audit log                                                            |          |          |    ✓     |
| Edit attendance directly                                             |          |          |          |

Admins are employees too. Nobody approves or reviews their own attendance. An admin's account is IT's to manage even through the employee record: HR can't remove an HR or IT admin, or change their email or name. Nobody can remove their own employee record.

## Before a real deployment

The compose file is set up so the demo starts with one command, which means some values are public. Change these first:

- `JWT_SECRET`: without it, compose falls back to a demo key written in this repository, and anyone who knows a key can sign tokens as any user. The services warn at every start while the demo key is in use, and refuse a key shorter than 32 characters. Generate one with `openssl rand -base64 48` and put it in `.env`.
- `INTERNAL_KEY`: the same applies. Anyone who knows it and can reach a service port can act as any user. Generate a different one the same way.
- `MYSQL_ROOT_PASSWORD` and the three service passwords in `docker/mysql/init.sql` and `docker-compose.yml`.
- `COOKIE_SECURE=true` once the site is served over HTTPS, so the refresh cookie is never sent in clear text.
- The seeded demo accounts all share `Password123!`. Start from an empty database, or lock or reset them.

## Development

Requirements: Node 22.12+ and pnpm.

```sh
pnpm install
pnpm dev:db                  # MySQL in Docker on port 3307, with the three schemas and users
cp .env.example .env         # then set JWT_SECRET and INTERNAL_KEY, each e.g. to: openssl rand -base64 48
pnpm build
```

Run each of these in its own terminal. Start the seed once the services have migrated: it fills an empty database and exits, and does nothing if accounts already exist.

```sh
node --env-file=.env backend/apps/auth/dist/main.js
node --env-file=.env backend/apps/employee/dist/main.js
node --env-file=.env backend/apps/attendance/dist/main.js
node --env-file=.env backend/apps/gateway/dist/main.js
node --env-file=.env backend/apps/seed/dist/main.js
pnpm dev:web                 # http://localhost:5173, proxies /api to the gateway on :3000
```

To stop, press `Ctrl+C` in each terminal, then stop the development database:

```sh
docker compose -f docker-compose.dev.yml down      # keeps the data
docker compose -f docker-compose.dev.yml down -v   # also deletes the data
```

## Tests

Every test project uses Vitest and runs from the repo root.

```sh
pnpm test        # backend unit tests and frontend component and flow tests
pnpm test:int    # service integration tests against MySQL (needs `pnpm dev:db`)
pnpm test:e2e    # gateway HTTP through to every service against MySQL (needs `pnpm dev:db`)
pnpm lint        # oxlint and prettier
```

The integration and e2e tests use their own `*_test` databases, so they don't touch your development data.

## Switching to Oracle

Only MySQL is built and tested. The schema avoids MySQL-only types and functions, so switching to Oracle takes the following steps:

1. Install the driver: `pnpm --filter @remcheck/common add oracledb`.
2. In `backend/libs/common/src/database.ts`, set `type: 'oracle'` and pass a `serviceName`/`sid` from env in place of `database`. Remove the MySQL-only `allowPublicKeyRetrieval` option.
3. Change `isDuplicateKey` in the same file to recognise Oracle's `ORA-00001`.
4. Create one Oracle user (schema) per service and point the `*_DB_*` variables at them.
5. Regenerate each service's migrations against Oracle with the TypeORM CLI, because the existing migration SQL is MySQL. Each service has one migration in `backend/apps/<service>/src/migrations`.

## Project structure

```
backend/
  apps/gateway       HTTP API, auth and role guards, Swagger
  apps/auth          users, passwords, tokens, accounts, audit log
  apps/employee      employees, departments, positions, schedules
  apps/attendance    attendance, photos, holidays, overtime, corrections, leave, reports
  apps/seed          demo data
  libs/contracts     message patterns and shared types (the TCP boundary)
  libs/common        config, database, WIB time, attendance rules, errors
  test/              end-to-end tests
frontend/
  src/components     custom components and shadcn/ui primitives
  src/features       screens, grouped by area (auth, me, admin/*)
  src/lib            API client, auth session, WIB formatting
backend/Dockerfile   one image per service, chosen by the APP build arg
frontend/Dockerfile  static build served by nginx
docker/mysql         schema and user setup for MySQL
```
