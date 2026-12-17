# 0005. Server state, drag and drop and API access in the web app

- **Status:** Accepted
- **Date:** 2026-12-17

## Context

Phase 2 ends with a Kanban board: the web app lists applications by status and
moves them through `PATCH /applications/:id/status`, which answers `409 Conflict`
when the pipeline does not allow a move (ADR 0004). It is the first time the web
app talks to the API, so it needs a way to reach it in development, to manage data
that lives on the server, and accessible drag and drop.

## Decision

- **TanStack Query** owns server state. The board is one query
  (`GET /applications`); a status change is a mutation with an **optimistic
  update**: the card moves at once, goes back if the API rejects the move (the
  API's message is shown above the board), and the board is refetched either way
  so it always ends up matching the server.
- **dnd-kit** (`@dnd-kit/core`) provides drag and drop with pointer and keyboard
  sensors (Space to pick up, arrows to move, Space to drop, Escape to cancel) and
  screen-reader announcements. A "Move to" button per allowed status in the detail
  dialog offers the same action without dragging.
- **The API is the only source of the transition rules.** Each application
  carries `allowedNext`; the board highlights those columns and never sends a move
  outside them. The `409` stays as the safety net for stale data or races.
- **Vite's dev proxy** forwards `/api/*` to the API (`API_PROXY_TARGET`, default
  `http://localhost:3000`), so the browser sees one origin and the API needs no
  CORS. CORS and the production URL are decided in the deploy phase.
- A typed client in `src/api/` is the only code that calls `fetch`; tests stub
  `fetch` with an in-memory fake of the API.

## Consequences

- Loading, error and retry states come from the query library instead of hand-written
  `useState` code; cache keys must be invalidated after every mutation.
- Optimistic moves give instant feedback, at the cost of a visible jump back when
  the API refuses a move.
- The web app does not duplicate the pipeline rules, but needs the API's
  `allowedNext` to highlight targets.
- Production needs a decision on how the web app reaches the API (same origin
  behind a reverse proxy, or CORS); the proxy only exists in development.

### Alternatives considered

- **`fetch` + `useState`:** no dependency, but caching, loading/error states,
  refetching and rollback would all be custom code.
- **Native HTML5 drag and drop:** no dependency, but no touch support and poor
  keyboard and screen-reader support.
- **Copying the transition table into the web app or a shared package:** works
  offline, but duplicates business rules or adds a build step between two
  TypeScript versions.
- **CORS in development:** closer to production, but opens the API to another
  origin before there is a reason to.
