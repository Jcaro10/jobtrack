# Contributing

## Workflow

1. Create a branch from `main`: `feat/applications-crud`, `fix/date-format`, `docs/readme`.
2. Make small, focused commits.
3. Open a pull request. CI must pass before merging.

## Commit messages

This repo follows [Conventional Commits](https://www.conventionalcommits.org/).
A Git hook validates every message.

```
<type>(<scope>): <short summary>
```

- **type:** `feat`, `fix`, `docs`, `test`, `refactor`, `chore`, `ci`, `perf`, `style`, `build`, `revert`
- **scope:** `web`, `api`, `ci`, `docs`, `deps`, `deps-dev`, `repo`

Examples:

```
feat(api): add endpoint to create an application
fix(web): keep the board scroll position after a drag
docs(repo): explain how to run the API locally
```

## Code quality

Before committing, a hook formats staged files with Prettier. Before pushing,
run the same checks CI runs:

```bash
npm run format:check
npm run lint
npm test
npm run test:e2e -w apps/api
npm run build
```

## Architecture decisions

Significant decisions are recorded as ADRs in [docs/adr](docs/adr). To propose
a new one, copy the [template](docs/adr/template.md) with the next number.
