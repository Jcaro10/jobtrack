# 0003. Prisma for persistence behind a Repository

- **Status:** Accepted
- **Date:** 2026-12-10

## Context

Phase 1 stores job applications in PostgreSQL. The API needs a typed way to
query the database and a versioned, reviewable history of schema changes that
runs the same way on a laptop, in CI and later in production.

The business logic (validation of what can change, "not found" handling, and
the status pipeline rules coming in Phase 2) should not be tied to a specific
database library. Its unit tests should run in milliseconds without a database.

## Decision

- Use **Prisma** (7.x) as the database toolkit. The schema lives in
  `apps/api/prisma/schema.prisma`; Prisma generates a typed client into
  `apps/api/src/generated/prisma` (not committed) and keeps versioned SQL
  migrations in `apps/api/prisma/migrations`.
- Apply the **Repository pattern**. `ApplicationsService` depends on the
  abstract class `ApplicationsRepository`, which also works as the Nest
  injection token. `PrismaApplicationsRepository` is the implementation wired
  in `ApplicationsModule`; `InMemoryApplicationsRepository` backs the service
  unit tests.
- Domain types live in `apps/api/src/applications/application.ts` and do not
  import anything from Prisma. The Prisma repository maps rows to domain
  objects at the boundary.

## Consequences

- The service and its unit tests know nothing about Prisma or SQL. Swapping
  the database library later means writing one new repository class.
- Schema changes are reviewed as SQL migrations in pull requests;
  `prisma migrate deploy` applies them in CI and before the e2e tests.
- Mapping has a cost: every repository method converts between Prisma rows and
  domain objects. For example, `appliedAt` is a `Date` in Prisma (a `DATE`
  column) but a `YYYY-MM-DD` string in the domain and the API.
- Prisma error codes (such as `P2025`, record not found) are translated inside
  the repository, so the service only sees `null` or `false`.
- The generated client must exist before building or testing. It is created on
  `npm install` (postinstall) or with `npm run db:generate -w apps/api`.
- The repository contract has to be kept in sync by two implementations; the
  e2e tests against a real PostgreSQL catch differences between them.

### Alternatives considered

- **TypeORM:** decorator-based entities fit NestJS, but its typings are looser
  and entities tend to mix persistence with domain concerns.
- **Drizzle:** lightweight and SQL-like with good types, but a younger
  ecosystem; Prisma's single schema file and migration workflow were
  preferred.
- **Prisma directly in the service:** less code, but every unit test would need
  a database or a Prisma mock, and Prisma types would leak into the business
  logic.
