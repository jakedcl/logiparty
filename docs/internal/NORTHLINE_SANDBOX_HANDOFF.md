# Northline sandbox handoff

## Goal

Give Jake and his agents a stable private URL where they can use the real Logiparty app with fictional Northline data. Start with existing sample jobs and the dispatch walkthrough. The first useful release must support switching personas, changing the simulated day, and resetting the workspace. Expand into public self-service only after the private workflow is repeatable.

## Checkpoint

- [Draft PR #105](https://github.com/jakedcl/logiparty/pull/105) adds a shared reference date for job windows, quotes, and invoices. The fixture now uses the New York time helpers from [PR #108](https://github.com/jakedcl/logiparty/pull/108). The stack also includes atomic activation from [PR #107](https://github.com/jakedcl/logiparty/pull/107).
- The stacked host-routing work in draft PR #106 maps one explicitly configured sandbox hostname to the seeded `northline` tenant. It keeps generated tenant URLs and Auth.js redirects on the configured sandbox origin. This is separate from the existing local-only development persona switcher.
- **Workspace contract** — [NORTHLINE_SANDBOX_WORKSPACE.md](./NORTHLINE_SANDBOX_WORKSPACE.md). Code on the controls branch adds migration `0030`, persisted simulated day + reset generation, allowlisted persona switching, a bottom toolbar on dashboard and portal, Northline-only fixture reset, cron no-op when the sandbox host is configured, and lock/calendar wiring through `getEffectiveNow()`.
- As of December 9, the dedicated Neon database was migrated and seeded with Northline only. It contained nine memberships, two client companies, five jobs, a quote, and an invoice.
- A dedicated Vercel project has Vercel Authentication for all deployments. On December 11 it had no deployment. Its canonical sandbox hostname and `AUTH_URL` were configured. The database connection and app auth secret were pending.

## Next milestone

1. Review the routing code and CI, including normal provider and tenant routing with the sandbox hostname variable absent.
2. In the dedicated sandbox Vercel project, verify access protection and confirm `AUTH_URL` and `NEXT_PUBLIC_NORTHLINE_SANDBOX_HOST` agree. Configure the sandbox-only `DATABASE_URL` and a fresh `AUTH_SECRET` in Vercel's environment settings. Keep production integrations outside the sandbox configuration.
3. Deploy the tested sandbox revision. Verify the protected entry and sign in through normal Auth.js as a Northline manager and a client. Confirm the expected tenant and dashboard or portal destination. Coordinate a sandbox-only fixture login with Jake if needed. The general `db:reset-seed` command targets several organizations and is unsuitable as a hosted workspace reset.
4. Agree the shared workspace contract before parallel development. Operator access survives persona switches. The selected persona belongs to each browser session. The simulated day and reset generation belong to the workspace.

## Subsequent work

| Lane | Scope |
| --- | --- |
| Clock | Display the frozen simulated date in New York time. Provide previous day, next day, and a date picker. Use one server-derived instant for the dashboard, job calendar, upcoming work, and reservation windows. Changes in date preserve edits. Real time still governs session expiration and maintenance. |
| Roles | Show one toolbar in the authenticated dashboard and client portal, including on mobile. Use normal sessions for the allowlisted fixture personas. Keep the current job open when the selected role can view it. |
| Reset | Restore the seed data and starting clock through the same private URL. Define how other open sessions re-enter. Protect reset from partial failure and concurrent edits. |
| Integration | One owner coordinates shared schema and access rules, then tests the full browser workflow. Give each coding agent its own branch and worktree after the shared contract is ready. |

The dispatch walkthrough moves from a Summit client request to manager scheduling, warehouse loading, and the driver's mobile run sheet. Verify Harbor sees its own jobs, and verify that moving the simulated day forward and back preserves edits. Then reset and replay. Keep quote-to-invoice as a separate walkthrough because portal requests and quote conversion can each create draft jobs.

During development, use a temporary integration branch for the sandbox. After the sandbox-only controls are ready and merged, both Vercel projects can track `main` with independent settings and databases. Keep a tested deployment available for interviews when needed. Use the [existing role walk](../../scripts/verification-role-walk.ts) and [golden path](../GOLDEN_PATH.md) as references.
