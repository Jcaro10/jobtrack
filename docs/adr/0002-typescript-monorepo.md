# 0002. TypeScript monorepo with npm workspaces

- **Status:** Accepted
- **Date:** 2026-05-01

## Context

JobTrack has a web frontend and a REST API. Keeping them in separate
repositories would duplicate tooling and make cross-cutting changes (for
example, a new field shown in the UI and stored by the API) span two pull
requests.

## Decision

- Use **TypeScript** on both sides, with strict mode enabled.
- Keep both apps in **one repository** under `apps/`, managed with **npm
  workspaces**. No extra monorepo tool (Nx, Turborepo) until build times
  justify it.
- Frontend: **React + Vite**. Backend: **NestJS**, chosen because its modules
  and dependency injection encourage a layered architecture from the start.
- Shared quality tooling (Prettier, Commitlint, Husky) lives at the root;
  each app keeps its own Oxlint and Vitest configuration.

## Consequences

- One `npm install`, one CI workflow, one place to read the code.
- A single feature can be implemented and reviewed in one pull request.
- npm workspaces have no task caching; CI runs every app on every change.
  Acceptable at this size, revisit if CI gets slow.
