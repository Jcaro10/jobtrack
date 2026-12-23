# 0006. Authentication with JWT cookies, refresh rotation and per-user ownership

- **Status:** Accepted
- **Date:** 2026-12-21

## Context

Until Phase 3 anyone who could reach the API could read and change every
application. Before any deploy the API needs accounts, a way to prove who is
calling, and a rule that people only see their own data. The web app reaches the
API through a same-origin proxy (`/api`, ADR 0005), so cookies work without CORS.

## Decision

- **Passwords** are hashed with **scrypt** from `node:crypto` (N=2^15, r=8, p=1,
  16-byte salt, 64-byte key), stored as `scrypt$N$r$p$salt$hash` so the cost can
  be raised later. bcrypt and argon2 need native install scripts, which the
  repository blocks (`allowScripts`, SECURITY.md). Passwords are 8–128 characters.
  Login hashes a dummy password for unknown emails so response time does not
  reveal which emails exist; both failures answer `401 Invalid email or password`.
- **Access token:** a JWT (HS256, pinned on verify) with `sub` = user id, valid 15
  minutes, in the `access_token` cookie (`HttpOnly`, `SameSite=Strict`, `Path=/`,
  `Secure` in production). Verifying it needs no database query. The secret comes
  from `JWT_ACCESS_SECRET`; the API refuses to start without it.
- **Refresh token:** 256 random bits in the `refresh_token` cookie, scoped to
  `Path=/api/auth` so it only travels to the auth endpoints (the path is the one
  the browser sees, before the proxy strips `/api`). Only its SHA-256 hash is
  stored (`refresh_tokens`), valid 7 days.
- **Rotation with reuse detection:** every login starts a token _family_. Each
  `POST /auth/refresh` revokes the presented token (compare-and-set, so only one
  request can use it) and issues a new one in the same family. Presenting a
  revoked token again means it was copied, so the whole family is revoked and the
  user must log in again. Logout revokes the family and clears both cookies.
  Consequence: a client must send one refresh at a time; two concurrent refreshes
  with the same token count as reuse and end the session (the web app serializes
  them, across tabs too, with a Web Lock).
- **CSRF:** `SameSite=Strict` cookies are never sent on cross-site requests, so
  another site cannot make the browser act as the user. No CSRF token for now.
- **Ownership:** `applications.user_id` is required (`ON DELETE CASCADE`). Every
  repository method takes the owner id and filters by it, so another user's
  application behaves exactly like a missing one: `404`, never `403`, which would
  reveal that the id exists. The migration deleted the applications created before
  accounts existed (demo data only).
- **Protected by default:** `JwtAuthGuard` is a global guard; routes opt out with
  `@Public()` (register, login, refresh, logout, `GET /`). A new endpoint that
  forgets a decorator fails closed (`401 Authentication required`).

## Consequences

- No CORS and no tokens in `localStorage`: an XSS bug cannot read the tokens.
- Access tokens cannot be revoked before they expire (up to 15 minutes after
  logout); refresh tokens can.
- An access token can outlive its deleted user. Reads then return nothing, and
  creating an application answers `401 Authentication required` (the foreign key
  on `user_id` rejects the insert), so the guard stays database-free.
- Register answers `409 Email already registered`, which reveals that an account
  exists; accepted for now (common practice, simpler UX).
- No rate limiting of login yet; needed before a public deploy.
- Refresh tokens are never purged; a cleanup job can delete expired rows later.
