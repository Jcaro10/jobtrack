# JobTrack

> Track your job applications from first contact to offer.

[![CI](https://github.com/Jcaro10/jobtrack/actions/workflows/ci.yml/badge.svg)](https://github.com/Jcaro10/jobtrack/actions/workflows/ci.yml)
![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)

Job hunting means dozens of applications, each one at a different stage, with
follow-ups that are easy to forget. JobTrack keeps every application in one
place, moves it through a clear pipeline and reminds you when to follow up.

I built it to organize my own job search, and to practice building software the
way professional teams do: layered architecture, tests, CI and documented
decisions.

## Status

🚧 People sign up, log in and move their own applications across a Kanban board,
where they can also add, edit and delete them. Applications that have been quiet for
days show up above the board as a reminder to follow up, and the Insights view shows
how many get an answer and how long each stage takes. See the [roadmap](#roadmap).

## Tech stack

| Layer    | Technology                                               |
| -------- | -------------------------------------------------------- |
| Frontend | React, TypeScript, Vite, TanStack Query, dnd-kit, Vitest |
| Backend  | NestJS, TypeScript, Vitest, Supertest                    |
| Database | PostgreSQL 18, Prisma 7, Docker Compose                  |
| Quality  | Oxlint, Prettier, Commitlint, Husky                      |
| CI/CD    | GitHub Actions, Dependabot, Docker _(Phase 6)_           |

The reasons behind these choices live in [docs/adr](docs/adr).

## Project structure

```
jobtrack/
├── apps/
│   ├── api/          # NestJS REST API (Prisma schema in api/prisma)
│   └── web/          # React single-page app
├── docker/           # Init scripts for the local PostgreSQL container
├── docs/
│   └── adr/          # Architecture Decision Records
├── compose.yaml      # Local PostgreSQL for development and e2e tests
└── .github/          # CI workflow, templates, Dependabot
```

## Getting started

**Requirements:** Node.js 22.22.2 or newer (see `.nvmrc`), npm 10+, Docker
with Compose (for the database).

```bash
git clone https://github.com/Jcaro10/jobtrack.git
cd jobtrack
npm install

# Database: start PostgreSQL and configure the API
docker compose up -d
cp apps/api/.env.example apps/api/.env
npm run db:deploy -w apps/api   # apply the migrations

npm run dev:api   # API on http://localhost:3000
npm run dev:web   # Web on http://localhost:5173
```

Open http://localhost:5173, create an account (or log in) and you land on your
Kanban board; `Log out` is in the header. You stay signed in for 7 days on that
browser: the session cookies are renewed automatically while you use the app, and
if the session can no longer be renewed you are asked to log in again. The API
needs `JWT_ACCESS_SECRET` first (see [Authentication](#authentication)). In development the web app
calls relative `/api/...` URLs and Vite's proxy forwards them to the API (without
the `/api` prefix), so the browser sees a single origin and the API needs no CORS
setup. If port 3000 is taken, run the API elsewhere and point the proxy at it:

```bash
# bash / zsh
PORT=3001 npm run dev:api
API_PROXY_TARGET=http://localhost:3001 npm run dev:web
```

```powershell
# PowerShell (one terminal each)
$env:PORT = '3001'; npm run dev:api
$env:API_PROXY_TARGET = 'http://localhost:3001'; npm run dev:web
```

On the board you can drag a card (press and hold on touch screens, or pick it up
with Space and move it with the arrow keys) to another column; only the statuses in its `allowedNext` accept the
drop. Click a card, or press Enter, for its details, status history and "Move to"
buttons. If the API rejects a move, the card goes back and the API's message is
shown above the board.

### Database

`compose.yaml` runs **PostgreSQL 18** (`postgres:18-alpine`) with user,
password and database `jobtrack` (local development only). It listens on port
`5432`; set `POSTGRES_PORT` to use another one. On the first start of an empty
volume, `docker/postgres/init/01-create-test-database.sql` also creates
`jobtrack_test`, the database used by the end-to-end tests.

| Command                  | What it does                                        |
| ------------------------ | --------------------------------------------------- |
| `docker compose up -d`   | Start PostgreSQL in the background                  |
| `docker compose ps`      | Show the container and its health status            |
| `docker compose down`    | Stop it; data is kept in the `postgres-data` volume |
| `docker compose down -v` | Stop it and **delete** all data                     |

The API reads its configuration from `apps/api/.env` (copied from
`apps/api/.env.example`; real environment variables always win):

| Variable            | Used for                                   |
| ------------------- | ------------------------------------------ |
| `PORT`              | Port the API listens on (default `3000`)   |
| `DATABASE_URL`      | Development database (`jobtrack`)          |
| `TEST_DATABASE_URL` | End-to-end test database (`jobtrack_test`) |

### Migrations

The schema lives in `apps/api/prisma/schema.prisma` and the versioned migrations
in `apps/api/prisma/migrations`. Prisma generates a typed client into
`apps/api/src/generated/prisma` (not committed). Run these from the repository
root:

| Command                                             | What it does                                           |
| --------------------------------------------------- | ------------------------------------------------------ |
| `npm run db:generate -w apps/api`                   | Generate the Prisma client                             |
| `npm run db:migrate -w apps/api -- --name <change>` | Create and apply a new migration after a schema change |
| `npm run db:deploy -w apps/api`                     | Apply pending migrations without creating new ones     |
| `npm run db:studio -w apps/api`                     | Browse the data in Prisma Studio                       |

`npm install` generates the client through a `postinstall` script. Recent npm
versions may block install scripts; if the build or tests cannot find
`src/generated/prisma`, run `npm run db:generate -w apps/api`.

The end-to-end tests (`npm run test:e2e`) use `TEST_DATABASE_URL`, apply the
migrations before running (`apps/api/test/global-setup.ts`) and wipe the
`applications` table (and, by cascade, the status history) between tests, so your
development data is never touched.
CI starts its own PostgreSQL service for them.

## API

### Authentication

Every route except the ones marked _public_ requires a session and answers
`401 Authentication required` without one. Sessions live in two `HttpOnly`,
`SameSite=Strict` cookies set by the API: `access_token` (a JWT, 15 minutes) and
`refresh_token` (7 days, sent only to `/api/auth`, rotated on every use). Design and
trade-offs: [ADR 0006](docs/adr/0006-authentication-and-ownership.md).

| Method | Path             | Success                                                     |
| ------ | ---------------- | ----------------------------------------------------------- |
| `POST` | `/auth/register` | _public_ · `201` with `{id, email, createdAt}`, session set |
| `POST` | `/auth/login`    | _public_ · `200` with the user, session set                 |
| `POST` | `/auth/refresh`  | _public_ · `200` with the user, both cookies replaced       |
| `POST` | `/auth/logout`   | _public_ · `204`, session revoked and cookies cleared       |
| `GET`  | `/auth/me`       | `200` with the logged-in user                               |

Register and login take `{"email": "...", "password": "..."}`; emails are
case-insensitive and passwords have 8–128 characters (`400` otherwise). Errors:
`409 Email already registered`, `401 Invalid email or password` (wrong password or
unknown email alike), `401 Invalid refresh token` (missing, unknown, expired or
reused; a reused token also ends every session that came from the same login).
A client must send one refresh at a time: two concurrent refreshes with the same
token count as reuse and end the session.

The API needs `JWT_ACCESS_SECRET` in `apps/api/.env` (a long random string, e.g.
`node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"`)
and does not start without it.

### Applications

Applications are private: each one belongs to the user who created it, and
another user's application answers `404`, exactly like one that does not exist.

| Method   | Path                               | Success                                      |
| -------- | ---------------------------------- | -------------------------------------------- |
| `POST`   | `/applications`                    | `201` with the new application               |
| `GET`    | `/applications`                    | `200` with all, latest applied first         |
| `GET`    | `/applications/:id`                | `200` with one application                   |
| `PATCH`  | `/applications/:id`                | `200` with the updated application           |
| `PATCH`  | `/applications/:id/status`         | `200` with the application in its new status |
| `GET`    | `/applications/:id/status-history` | `200` with its status changes, oldest first  |
| `DELETE` | `/applications/:id`                | `204` with no body                           |

An application has:

- **Required:** `company`, `position`, `status`, `appliedAt` (`YYYY-MM-DD`).
- **Optional:** `jobUrl` (URL), `location`, `workMode` (`REMOTE`, `HYBRID`,
  `ONSITE`), `salaryRange`, `notes`, `contactName`, `contactEmail` (email),
  `source` (`LINKEDIN`, `REFERRAL`, `COMPANY_SITE`, `OTHER`).
- **Set by the API:** `id` (UUID), `createdAt`, `updatedAt`, and `allowedNext`:
  the statuses it can move to next, in pipeline order (`[]` for a final
  status). It is computed from the pipeline below, not stored. Clients can use
  it to offer only valid moves; the API still answers `409` to any other move.
- **Follow-up:** `followUpAt` (`YYYY-MM-DD` or `null`), the day to follow up on it. The
  API sets it on creation and on every status change: 7 days in `APPLIED`, 5 in the
  later stages, `null` in `WISHLIST` and the final statuses. `PATCH /applications/:id`
  can postpone it or clear it with `null`; in a status without follow-up a date answers
  `409` ([ADR 0007](docs/adr/0007-follow-up-reminders.md)).

`status` is one of `WISHLIST`, `APPLIED`, `SCREENING`, `TECHNICAL_INTERVIEW`,
`FINAL_INTERVIEW`, `OFFER`, `ACCEPTED`, `REJECTED`, `WITHDRAWN`. It is set on
creation and then changes only through `PATCH /applications/:id/status`
(body `{"status":"SCREENING"}`), which follows the pipeline
([ADR 0004](docs/adr/0004-state-pattern-for-status-pipeline.md)):

| From                                | Can move to                                                                             |
| ----------------------------------- | --------------------------------------------------------------------------------------- |
| `WISHLIST`                          | `APPLIED`, `WITHDRAWN`                                                                  |
| `APPLIED`                           | `SCREENING`, `TECHNICAL_INTERVIEW`, `FINAL_INTERVIEW`, `OFFER`, `REJECTED`, `WITHDRAWN` |
| `SCREENING`                         | `TECHNICAL_INTERVIEW`, `FINAL_INTERVIEW`, `OFFER`, `REJECTED`, `WITHDRAWN`              |
| `TECHNICAL_INTERVIEW`               | `FINAL_INTERVIEW`, `OFFER`, `REJECTED`, `WITHDRAWN`                                     |
| `FINAL_INTERVIEW`                   | `OFFER`, `REJECTED`, `WITHDRAWN`                                                        |
| `OFFER`                             | `ACCEPTED`, `REJECTED`, `WITHDRAWN`                                                     |
| `ACCEPTED`, `REJECTED`, `WITHDRAWN` | nothing (final statuses)                                                                |

Every change, including the initial status (`from: null`), is recorded with
`id`, `applicationId`, `from`, `to` and `changedAt`, and listed by
`GET /applications/:id/status-history`. Deleting an application deletes its
history.

`GET /insights` summarizes the user's applications: how many were `sent`, `replied`
(a rejection is a reply too), `interviewed` and `offered`; the median days in each
finished stage (`stages`); and the replies by source (`sources`). The exact rules are in
[ADR 0008](docs/adr/0008-insights-computed-on-read.md).

Errors: invalid input or unknown properties return `400` and store nothing; an
`:id` that is not a UUID returns `400`; an unknown id returns `404`. A status
change the pipeline does not allow (including to the same status), or one that
raced with another change, returns `409 Conflict` and changes nothing. In
`PATCH /applications/:id`, omitted fields stay as they are and `null` clears an
optional field; the required fields can be changed but not set to `null`, and
sending `status` returns `400`.

```bash
# Log in once and keep the cookies in a file, then send them with every call
curl -c cookies.txt -X POST http://localhost:3000/auth/register \
  -H 'Content-Type: application/json' \
  -d '{"email":"ana@example.com","password":"correct horse battery"}'
curl -b cookies.txt -X POST http://localhost:3000/applications \
  -H 'Content-Type: application/json' \
  -d '{"company":"Acme","position":"Backend Developer","status":"APPLIED","appliedAt":"2026-12-01","workMode":"REMOTE"}'
```

## Scripts

Run from the repository root:

| Command                | What it does                        |
| ---------------------- | ----------------------------------- |
| `npm run dev:web`      | Start the frontend in watch mode    |
| `npm run dev:api`      | Start the API in watch mode         |
| `npm run lint`         | Lint every app                      |
| `npm test`             | Run every unit test suite           |
| `npm run test:e2e`     | Run the API end-to-end tests        |
| `npm run build`        | Type-check and build every app      |
| `npm run format`       | Format the whole repo with Prettier |
| `npm run format:check` | Check formatting without writing    |

## Roadmap

- [x] **Phase 0 — Foundations:** monorepo, linting, formatting, Conventional Commits, CI
- [x] **Phase 1 — Applications CRUD:** company, role, link, date, notes (PostgreSQL + Prisma, REST API, validation, Repository pattern)
- [x] **Phase 2 — Pipeline:** Applied → Interview → Offer / Rejected (State pattern, status history, Kanban board)
- [x] **Phase 3 — Users:** sign up, log in, private data (JWT, guards, password hashing)
- [ ] **Phase 4 — Reminders:** follow-up reminders on the board (done), by email with a scheduled job (after the deploy)
- [x] **Phase 5 — Insights:** response rate, time per stage, replies by source (aggregations, charts)
- [ ] **Phase 6 — Deploy:** Docker images and a public demo

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md).

## Security

See [SECURITY.md](SECURITY.md) to report a vulnerability and for the known,
accepted `npm audit` findings.

## License

[MIT](LICENSE)
