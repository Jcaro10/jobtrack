# JobTrack design system

First synced from the only project design source at the time, `apps/web/src/index.css`,
which defined a font stack, one text color, one background color and a narrow `.app`
container (the "(project)" sections record those original values; `.app` has since been
replaced). Everything below the "Board system" heading was introduced for the
Kanban board (design/kanban), accepted by the user in Phase 2, and lives as CSS custom
properties in `apps/web/src/styles/tokens.css`.

## Colors (project)

| Token              | Value     | Usage           | Source                   |
| ------------------ | --------- | --------------- | ------------------------ |
| `:root color`      | `#1f2937` | Body text       | `apps/web/src/index.css` |
| `:root background` | `#f9fafb` | Page background | `apps/web/src/index.css` |

Contrast: `#1f2937` on `#f9fafb` = 14.05:1.

## Typography (project)

| Token               | Value                   | Usage    | Source                   |
| ------------------- | ----------------------- | -------- | ------------------------ |
| `:root font-family` | `system-ui, sans-serif` | All text | `apps/web/src/index.css` |

The original stylesheet defined no type scale; the board system below adds one.

## Layout (project)

| Token            | Value       | Usage                                  | Source                   |
| ---------------- | ----------- | -------------------------------------- | ------------------------ |
| `body margin`    | `0`         | Reset                                  | `apps/web/src/index.css` |
| `.app max-width` | `48rem`     | Single-column page container (removed) | original `index.css`     |
| `.app margin`    | `4rem auto` | Centered container (removed)           | original `index.css`     |
| `.app padding`   | `0 1.5rem`  | Container gutters (removed)            | original `index.css`     |

Note: a 48rem (768px) container is too narrow for a board, so the app now uses a
full-width `.page` layout and the `.app` container was removed from `index.css`.

## Spacing (project)

None defined.

## Radius (project)

None defined.

## Shadows (project)

None defined.

## Motion (project)

None defined.

## Components (project)

None defined (apps/web is a bare scaffold).

---

# Board system (accepted in Phase 2)

Introduced with the Kanban artboards and accepted as project tokens. Neutrals extend
the gray family the project already uses (`#1f2937`, `#f9fafb`). All text pairs were
measured for WCAG AA (ratios listed).

## Colors

| Token              | Value                                                              | Usage                                                             | Contrast                             |
| ------------------ | ------------------------------------------------------------------ | ----------------------------------------------------------------- | ------------------------------------ |
| `--surface`        | `#ffffff`                                                          | Cards, columns, drawer                                            | —                                    |
| `--surface-sunken` | `#f3f4f6`                                                          | Column body, skeletons, disabled zones                            | —                                    |
| `--border`         | `#e5e7eb`                                                          | Dividers, card edge (decorative)                                  | —                                    |
| `--border-strong`  | `#d1d5db`                                                          | Column outline, inputs                                            | —                                    |
| `--text-muted`     | `#4b5563`                                                          | Secondary text, meta                                              | 7.23 on `#f9fafb`, 6.87 on `#f3f4f6` |
| `--text-subtle`    | `#6b7280`                                                          | Tertiary text (dates), ≥12px only                                 | 4.63 on `#f9fafb`, 4.83 on white     |
| `--accent`         | `#2563eb`                                                          | Primary actions, links, selection                                 | 5.17 on white; white on it 5.17      |
| `--focus`          | `#2563eb`                                                          | 2px focus ring + 2px offset                                       | 4.95 on `#f9fafb` (≥3:1 non-text)    |
| `--valid`          | `#15803d`                                                          | Valid drop target outline + label                                 | 5.02 on white, 4.79 on `--valid-bg`  |
| `--valid-bg`       | `#f0fdf4`                                                          | Valid drop target fill                                            | —                                    |
| `--danger`         | `#b91c1c`                                                          | Error text, rejected move                                         | 5.91 on `--danger-bg`                |
| `--danger-bg`      | `#fef2f2`                                                          | Error toast / banner fill                                         | —                                    |
| `--danger-border`  | `#fca5a5`                                                          | Error toast / banner edge (decorative; icon + text carry meaning) | —                                    |
| `--inverse-bg`     | `#1f2937`                                                          | Keyboard-move help bar (project text color, inverted)             | `#f9fafb` on it 14.05                |
| `--inverse-raised` | `#374151`                                                          | `kbd` keys inside the inverse bar, border `#6b7280`               | `#f9fafb` on it 9.9                  |
| `--scrim`          | `rgba(17,24,39,.32)`                                               | Behind modal drawer / dialog                                      | —                                    |
| `--scroll-edge`    | `rgba(17,24,39,.14)`                                               | Horizontal scroll edge shadows (board 01)                         | —                                    |
| `--hatch`          | `repeating-linear-gradient(135deg,#f3f4f6 0 8px,#f9fafb 8px 16px)` | Invalid drop target background                                    | —                                    |

### Status colors

Each status has a foreground (label text and the column accent line) and a tint
(badge background). Color is never the only cue: every column and badge carries the
status name.

| Token               | Value     | Usage                    | Contrast          |
| ------------------- | --------- | ------------------------ | ----------------- |
| `--st-wishlist-fg`  | `#475569` | Wishlist                 | 6.92 on `#f1f5f9` |
| `--st-wishlist-bg`  | `#f1f5f9` | Wishlist tint            | —                 |
| `--st-applied-fg`   | `#1d4ed8` | Applied                  | 5.49 on `#dbeafe` |
| `--st-applied-bg`   | `#dbeafe` | Applied tint             | —                 |
| `--st-screening-fg` | `#4338ca` | Screening                | 6.41 on `#e0e7ff` |
| `--st-screening-bg` | `#e0e7ff` | Screening tint           | —                 |
| `--st-technical-fg` | `#6d28d9` | Technical interview      | 5.98 on `#ede9fe` |
| `--st-technical-bg` | `#ede9fe` | Technical interview tint | —                 |
| `--st-final-fg`     | `#86198f` | Final interview          | 7.08 on `#fae8ff` |
| `--st-final-bg`     | `#fae8ff` | Final interview tint     | —                 |
| `--st-offer-fg`     | `#92400e` | Offer                    | 6.37 on `#fef3c7` |
| `--st-offer-bg`     | `#fef3c7` | Offer tint               | —                 |
| `--st-accepted-fg`  | `#166534` | Accepted (final)         | 6.49 on `#dcfce7` |
| `--st-accepted-bg`  | `#dcfce7` | Accepted tint            | —                 |
| `--st-rejected-fg`  | `#b91c1c` | Rejected (final)         | 5.30 on `#fee2e2` |
| `--st-rejected-bg`  | `#fee2e2` | Rejected tint            | —                 |
| `--st-withdrawn-fg` | `#4b5563` | Withdrawn (final)        | 6.87 on `#f3f4f6` |
| `--st-withdrawn-bg` | `#f3f4f6` | Withdrawn tint           | —                 |

## Typography

Font family stays the project's `system-ui, sans-serif`. Dates and counts use
`font-variant-numeric: tabular-nums`. `--font-mono`:
`ui-monospace, SFMono-Regular, Menlo, Consolas, monospace` (system fonts only), used
only for the verbatim API error message and raw enum values in the history.

| Token     | Value         | Usage                                |
| --------- | ------------- | ------------------------------------ |
| `--fs-xs` | `12px / 16px` | Meta, keyboard hints, counts         |
| `--fs-sm` | `13px / 18px` | Card position, timeline text         |
| `--fs-md` | `14px / 20px` | Card company (600), body             |
| `--fs-lg` | `16px / 24px` | Drawer title, section headings (600) |
| `--fs-xl` | `20px / 28px` | Page title (600)                     |

Weights: 400 regular, 600 emphasis. Column headings 13px/600 with the status name in
sentence case ("Technical interview"), never the raw enum.

## Spacing

| Token    | Value  | Usage                           |
| -------- | ------ | ------------------------------- |
| `--sp-1` | `4px`  | Icon gaps                       |
| `--sp-2` | `8px`  | Between cards, inside meta rows |
| `--sp-3` | `12px` | Card padding, column gaps       |
| `--sp-4` | `16px` | Column padding, drawer sections |
| `--sp-5` | `24px` | Page gutters, drawer padding    |
| `--sp-6` | `32px` | Large section gaps              |

## Radius

| Token      | Value   | Usage                  |
| ---------- | ------- | ---------------------- |
| `--r-sm`   | `4px`   | Badges, kbd            |
| `--r-md`   | `8px`   | Cards, buttons, toasts |
| `--r-lg`   | `12px`  | Columns, drawer, lanes |
| `--r-pill` | `999px` | Count pills            |

## Shadows

| Token          | Value                                                               | Usage              |
| -------------- | ------------------------------------------------------------------- | ------------------ |
| `--sh-card`    | `0 1px 2px rgba(17,24,39,.06), 0 1px 3px rgba(17,24,39,.10)`        | Resting card       |
| `--sh-lift`    | `0 12px 24px -4px rgba(17,24,39,.22), 0 4px 8px rgba(17,24,39,.08)` | Card being dragged |
| `--sh-overlay` | `0 20px 40px -8px rgba(17,24,39,.25)`                               | Drawer, toast      |

## Motion

| Token        | Value                    | Usage                                  |
| ------------ | ------------------------ | -------------------------------------- |
| `--dur-fast` | `120ms`                  | Hover, drop-target highlight           |
| `--dur-base` | `200ms`                  | Drawer slide, toast enter, card settle |
| `--ease-out` | `cubic-bezier(.2,0,0,1)` | All enter/settle transitions           |

Stagger: none (cards never animate in sequence). Skeleton shimmer: 1.2s linear loop.

Reduced motion (`prefers-reduced-motion: reduce`): durations become `0ms`, the drawer
and toast appear in place without travel, the dragged card loses its tilt, and the
skeleton shimmer stops (static gray blocks). State changes stay visible through
outline, fill and text, never through motion alone.

## Components

- **Card** — white, `--r-md`, `--sh-card`, 12px padding. Company 14/600, position
  13 `--text-muted`, meta 12 `--text-muted`, date 12 `--text-subtle`. Whole card is the
  drag handle (dnd-kit) with `role="button"`, `aria-roledescription="draggable"` and
  shared instructions. Focus: 2px `--focus` ring, 2px offset, plus an inline hint
  "Press Space to pick up · Enter for details" (final cards: "Final status").
- **Column / lane** — header with status name, count pill, 3px top accent line in the
  status fg. Empty state: what belongs here plus how cards arrive.
- **Drag targets** — valid: 2px dashed `--valid` outline, `--valid-bg` fill and the
  label "Drop to move here"; hovered valid: solid outline and "Release to move to
  <Status>". Invalid: body at 45% opacity, hatched, label "Not allowed from <Status>"
  kept at full contrast. Origin column keeps a dashed placeholder.
- **Error (409)** — `--danger-bg`, `--danger-border`, icon + title "Couldn't move
  <Company>", the API message verbatim, outcome ("nothing was changed"), Dismiss.
  `role="alert"`.
- **Status badge** — status tint background, status fg text, `--r-sm`.
- **History timeline** — vertical list oldest→newest, first entry "Created as
  <Status>" (from `null`), others "<From> → <To>" with full date; current status marked.
- **Drawer** — 400px right panel, `role="dialog"`, focus to Close, Escape closes and
  returns focus to the card.
