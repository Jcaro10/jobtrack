# 0001. Record architecture decisions

- **Status:** Accepted
- **Date:** 2026-05-01

## Context

Decisions made early in a project shape everything after them, but the reasons
behind them are easily forgotten. Future contributors (including me in six
months) need to know why the code looks the way it does.

## Decision

Record every significant architectural decision as a short Markdown file in
`docs/adr`, following Michael Nygard's format: context, decision, consequences.
ADRs are numbered and never edited after acceptance; a new ADR supersedes an
old one instead.

## Consequences

- Decisions are reviewable in pull requests like any other change.
- Writing an ADR takes a few minutes per decision.
- The history of the project's reasoning stays in the repository.
