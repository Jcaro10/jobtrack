# 0007. Follow-up reminders as a stored date

- **Status:** Accepted
- **Date:** 2026-12-23

## Context

People lose track of applications nobody answered. JobTrack cannot know when a
company replies: the job link is a public page and the answer arrives by email.
It does know how long an application has been in the same status.

## Decision

Each application stores `followUpAt`, the day to follow up on it, or `null`.

- **The API sets it.** Each status state (ADR 0004) says how many days to wait:
  7 in `APPLIED`, 5 in `SCREENING`, the interviews and `OFFER`, none in `WISHLIST`
  and the final statuses. It counts from the application date when an application
  is created as `APPLIED`, and from the current day on every other creation or
  status change. Correcting `appliedAt` while in `APPLIED` recalculates it.
- **The user can postpone it** through `PATCH /applications/:id`. The new date is
  stored only if the status has not changed meanwhile, so a rejected application
  never gets a reminder.
- **The web app compares it with today** and lists what is due above the board.

## Consequences

- No scheduled job or event bus yet: nothing has to happen while nobody is looking.
  Reminders by email will need a job, and it can query this column.
- Deriving the date from the history on every read would avoid the column, but
  postponing would need to store something anyway.
- People only see a reminder when they open JobTrack.
- The API uses the UTC day because it does not know the user's time zone, so a
  date it sets in the evening can be one day off. The web app uses the local day.
- The waiting times are fixed in code; there are no settings.
