# Northline sandbox workspace contract

Short contract for the private Northline deployment (`NEXT_PUBLIC_NORTHLINE_SANDBOX_HOST`).

## Access layers

| Layer | What it is | Survives persona switch? |
| --- | --- | --- |
| **Operator / entry** | Vercel deployment protection (and normal app login). Who may reach the URL at all. | Yes — unrelated to the in-app persona. |
| **App persona** | Auth.js session for one allowlisted Northline seed user (manager, warehouse, client, etc.). Real membership flags and RLS apply. | Per browser session; switching persona replaces the session user. |

## Shared workspace state (one row per sandbox database)

- **Simulated instant** (`simulated_at`): one New York–anchored clock for the whole workspace. Dashboard calendar “today”, month fallback, inventory/fleet lock windows, and activation SQL use this instant — not the server clock.
- **Reset generation** (`reset_generation`): monotonic counter bumped on every successful workspace reset.

Job rows and statuses are **not** changed when the simulated day moves; only time-based reads (locks, calendar highlight, etc.) change.

## Per-session state

- The signed-in seed persona (email, roles, client company).
- Optional `northlineSandboxResetGeneration` on the JWT: snapshot of `reset_generation` at sign-in.

## Stale sessions after a reset

When `reset_generation` in the database is greater than the value on the session, the app treats the session as stale:

1. Authenticated layouts redirect to `/login?sandbox=stale`.
2. After sign-in (or a persona switch), the new session picks up the current generation.

Reset restores the **starting persona** (Morgan manager) for the operator who clicked reset via an immediate credentials sign-in. Other browsers re-enter through login or the sandbox toolbar.

## Reset recoverability

Reset runs as one database transaction guarded by a transaction-scoped Postgres advisory lock (`pg_advisory_xact_lock`), because the Neon HTTP driver does not keep session-level locks between statements. Inside that transaction it deletes only the `northline` organization subtree, re-runs the Northline fixture seed with the canonical fixture reference instant, resets `simulated_at` and bumps `reset_generation`. Operator URL and env configuration are untouched. If any statement fails, the whole reset rolls back and the workspace keeps its previous data; concurrent resets run one after another.

## Inert outside the sandbox

If `NEXT_PUBLIC_NORTHLINE_SANDBOX_HOST` is unset, all sandbox modules, toolbar UI, and server actions no-op or throw closed — production tenants behave as before.