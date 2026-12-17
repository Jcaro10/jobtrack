# @jobtrack/web

React + Vite single-page app for JobTrack: a Kanban board of job applications. See
the [root README](../../README.md) for setup and scripts.

```bash
npm run dev    # http://localhost:5173 (proxies /api to API_PROXY_TARGET, default http://localhost:3000)
npm test       # Vitest + Testing Library (fetch is stubbed; no API needed)
npm run build  # type-check and production build
```

Structure:

- `src/api/` — typed API client (the only place that calls `fetch`).
- `src/board/` — board components, TanStack Query hooks and pure board state.
- `src/styles/tokens.css` — design tokens from `design/system.md`.
