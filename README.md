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

🚧 **Phase 0 — Foundations.** Repository, tooling and CI are in place. Business
features start in Phase 1. See the [roadmap](#roadmap).

## Tech stack

| Layer    | Technology                                     |
| -------- | ---------------------------------------------- |
| Frontend | React, TypeScript, Vite, Vitest                |
| Backend  | NestJS, TypeScript, Vitest, Supertest          |
| Database | PostgreSQL + Prisma _(Phase 1)_                |
| Quality  | Oxlint, Prettier, Commitlint, Husky            |
| CI/CD    | GitHub Actions, Dependabot, Docker _(Phase 6)_ |

The reasons behind these choices live in [docs/adr](docs/adr).

## Project structure

```
jobtrack/
├── apps/
│   ├── api/          # NestJS REST API
│   └── web/          # React single-page app
├── docs/
│   └── adr/          # Architecture Decision Records
└── .github/          # CI workflow, templates, Dependabot
```

## Getting started

**Requirements:** Node.js 22.22.2 or newer (see `.nvmrc`), npm 10+.

```bash
git clone https://github.com/Jcaro10/jobtrack.git
cd jobtrack
npm install

npm run dev:api   # API on http://localhost:3000
npm run dev:web   # Web on http://localhost:5173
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
- [ ] **Phase 1 — Applications CRUD:** company, role, link, date, notes (REST API, validation, Repository pattern)
- [ ] **Phase 2 — Pipeline:** Applied → Interview → Offer / Rejected (State pattern, Kanban board)
- [ ] **Phase 3 — Users:** sign up, log in, private data (JWT, guards, password hashing)
- [ ] **Phase 4 — Reminders:** follow-up notifications (scheduled jobs, domain events)
- [ ] **Phase 5 — Insights:** response rate, time per stage (aggregations, charts, caching)
- [ ] **Phase 6 — Deploy:** Docker images and a public demo

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md).

## License

[MIT](LICENSE)
