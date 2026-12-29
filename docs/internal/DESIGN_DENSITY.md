# Design density — shared list and type system

Read this before changing staff or portal lists. One pattern; do not invent a second theme per page.

Product rule: no new required steps, fields, or planning for crews. Strengthen what exists.

## Tokens (`.lp-app`)

| Token | Use |
|-------|-----|
| `--ink` | Primary text, row titles |
| `--ink-2` | Body / supporting copy |
| `--ink-3` | Metadata, dates, subtitles |
| `--line` / `--line-strong` | Borders |

Do not use `text-neutral-*` or `border-neutral-*` on list pages. Tenant color and contrast follow the ink tokens.

## Type

- Page title: `PageHeader` (`components/ui/page-header.tsx`) → `lp-page-title` + optional `lp-page-sub`.
- Section: `app-section-label` or `lp-section-title`, count in `lp-section-meta`.
- Body: 13–14px. Metadata: `app-table-meta` (`text-xs`, `--ink-3`).

## Stacked cells

Use `TwoLineCell` in dense lists:

- `primary` — medium weight, `--ink`
- `secondary` — `app-table-meta`, `line-clamp-2`

Stack related facts (job + client, title + client) instead of extra columns on narrow layouts.

## Tables

Prefer `DataTable` + `SurfaceCard`.

| Prop | Convention |
|------|------------|
| `columns` | Desktop headers. `cellClassName: "app-table-meta …"` for dates and quiet values. |
| `hideOnDesktop` | Drop the column from the desktop table only. |
| `mobileCard` | Required for scan-friendly mobile: `title`, `subtitle`, `footer`, optional `topStart` / `topEnd`, `href`. |
| `rowHref` | Fallback tap target when `mobileCard.href` is omitted. |
| `emptyMessage` / `emptyClassName` | Compact empty inside the table (`lp-data-table-empty` + `app-table-meta`). |
| Page-level empty | `app-empty` when the table is not rendered. |

Desktop (≥768px): `.lp-table`. Mobile: stacked cards, whole card tappable when `href` is set.

Row actions: `lp-link-quiet` or `RowActionsMenu`. Status: `StatusBadge`. Missing truck/crew: `UnassignedBadge`.

## Proof pages

Jobs list (`components/jobs/jobs-list-table.tsx`) and Quotes (`app/(tenant)/dashboard/quotes/page.tsx`) follow this note. Dispatch is the scan-line reference; later parts migrate other lists the same way.

## Do not

New component library, dark mode, sidebar redesign, or extra required crew fields.
