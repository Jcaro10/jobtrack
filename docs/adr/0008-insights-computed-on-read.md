# 0008. Insights computed on read, without a cache

- **Status:** Accepted
- **Date:** 2026-12-23

## Context

People want to know how their search is going: how many applications get an
answer, how long each stage takes and which sources work. The status history
(ADR 0004) already holds what is needed. The roadmap mentioned caching.

## Decision

`GET /insights` reads the user's applications with their history in one
repository call and a pure function computes the numbers on every request.

- An application is **sent** once it leaves the wishlist, unless it was withdrawn
  straight from there.
- A **reply** is any later stage or a rejection. Reaching a later stage counts as
  reaching the skipped ones, so an offer also counts as an interview.
- **Time per stage** is the median of the stages already finished, in whole UTC
  days. `APPLIED` counts from the application date, or from the move when the
  application was in the wishlist first.
- The web app draws the bars with HTML and CSS and keeps the current view in the
  address (`#insights`).

## Consequences

- Nothing can be stale and there is no cache to invalidate. One user has at most
  hundreds of applications, so this should stay cheap; if it ever does not, the
  sums can move to SQL behind the same endpoint.
- The rules are unit tested without a database.
- Times depend on when people move their cards, not on when the company answered.
- No chart library or router to maintain. More views or richer charts would be a
  reason to reconsider.
