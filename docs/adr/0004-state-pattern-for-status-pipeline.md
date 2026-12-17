# 0004. State pattern for the application status pipeline

- **Status:** Accepted
- **Date:** 2026-12-17

## Context

Until Phase 1 any status could be set through `PATCH /applications/:id`, so an
application could jump from `REJECTED` back to `OFFER`. Phase 2 adds the
business rules of the hiring pipeline and a history of every status change,
which later phases (reminders, insights such as time per stage) will read.

The rules must live in one place, be easy to test exhaustively and stay
independent from HTTP and Prisma (see ADR 0003).

## Decision

- Model each status with the **State pattern**
  (`apps/api/src/applications/status/application-status-state.ts`). Every
  status is a state object that lists the statuses that can follow it;
  `ACCEPTED`, `REJECTED` and `WITHDRAWN` share a final state with none. The
  service asks the current state (`transitionTo`) instead of using
  `if`/`switch` rules. An invalid move raises a domain error that the service
  turns into `409 Conflict`.
- Moves go forward only (stages can be skipped) plus exits to `REJECTED` or
  `WITHDRAWN` from any non-final status. Moving to the same status is not a
  transition and is rejected.
- Status changes have a **dedicated endpoint**, `PATCH /applications/:id/status`.
  The general `PATCH /applications/:id` no longer accepts `status`, so no change
  can skip the rules or the history.
- Store the history in a `status_changes` table (`from_status`, `to_status`,
  `changed_at`, cascade-deleted with its application). Creating an application
  records its initial status with `from_status = NULL`; the migration backfills
  that first entry for existing applications. The history is listed by an
  autoincrement `sequence` column, not by `changed_at`, because timestamps can
  tie.
- The repository applies a change as a **compare-and-set** inside one
  transaction: it updates the row only `WHERE status = <status read>` and then
  inserts the history entry. If another request changed the status first,
  nothing is written and the API answers `409`.

## Consequences

- Adding a status or changing its rules touches one class and its exhaustive
  unit test (every from/to pair is checked).
- Clients that changed the status through `PATCH /applications/:id` must use the
  new endpoint; sending `status` there now returns `400`.
- The rules live in code, not in the database: a manual SQL update can still
  bypass them. That is acceptable while the API is the only writer.
- Two concurrent changes cannot both win, without explicit locks or a
  serializable isolation level.

### Alternatives considered

- **A transition table (`Record<status, status[]>`) checked with `includes`:**
  shorter, and equivalent for today's rules. The State pattern was preferred
  because states will gain behavior in later phases (for example, which
  reminders a status schedules) and it is a learning goal of this project.
- **Database triggers or CHECK constraints:** enforce rules for every writer,
  but split business logic between SQL and TypeScript and are harder to test.
- **Optimistic locking with a `version` column:** also prevents lost updates,
  but needs a schema change for every write; the status itself already works
  as the expected value.
