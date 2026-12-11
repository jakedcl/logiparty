/**
 * One-off data fix that goes with reading datetime-local inputs as New York time.
 *
 * Before that change, the server read "2026-12-10T20:00" with its own clock.
 * On Vercel that clock is UTC, so 8 PM Eastern was stored as 20:00 UTC (3 PM
 * Eastern). This moves every typed-in time so it means what staff typed: the
 * stored UTC wall clock is re-read as New York wall clock.
 *
 *   DATABASE_URL=... npx tsx scripts/shift-times-to-new-york.ts           # dry run
 *   DATABASE_URL=... npx tsx scripts/shift-times-to-new-york.ts --apply   # write
 *
 * Run it once, right after deploying the code change. It records itself in
 * `data_fixes` in the same transaction and refuses to run twice. It is not a
 * migration file on purpose: scripts/run-migrations.ts re-runs every file.
 *
 * Only run it if production stored times in UTC. Check one job you know first:
 * an 8 PM job should show `job_start` ending in `20:00:00+00` before the fix.
 */
import { neon } from "@neondatabase/serverless";

export const FIX_NAME = "2026-12-shift-typed-times-to-new-york";

/** Columns filled from datetime-local inputs (or copied from them). */
export const SHIFTED_COLUMNS: Record<string, string[]> = {
  jobs: [
    "job_start",
    "job_end",
    "load_in_start",
    "load_in_end",
    "load_out_start",
    "load_out_end",
  ],
  quotes: ["event_start", "event_end"],
  availability_requests: ["start_time", "end_time"],
};

const shift = (col: string) =>
  `${col} = (${col} AT TIME ZONE 'UTC') AT TIME ZONE 'America/New_York'`;

export function fixStatements(): string[] {
  return [
    `CREATE TABLE IF NOT EXISTS data_fixes (name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())`,
    // Fails with a unique violation on a second run, which rolls everything back.
    `INSERT INTO data_fixes (name) VALUES ('${FIX_NAME}')`,
    ...Object.entries(SHIFTED_COLUMNS).map(
      ([table, cols]) => `UPDATE ${table} SET ${cols.map(shift).join(", ")}`
    ),
  ];
}

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL required");
  const apply = process.argv.includes("--apply");
  const sql = neon(url);

  const done = await sql.query(
    `SELECT applied_at FROM data_fixes WHERE name = $1`,
    [FIX_NAME]
  ).catch(() => []);
  if (done.length > 0) {
    console.log(`Already applied at ${done[0].applied_at}. Nothing to do.`);
    return;
  }

  for (const [table, cols] of Object.entries(SHIFTED_COLUMNS)) {
    const counts = cols.map((c) => `count(${c}) AS ${c}`).join(", ");
    const [row] = await sql.query(`SELECT count(*) AS rows, ${counts} FROM ${table}`);
    console.log(`${table}:`, row);
  }
  const sample = await sql.query(
    `SELECT name, job_start AS before,
            (job_start AT TIME ZONE 'UTC') AT TIME ZONE 'America/New_York' AS after
     FROM jobs WHERE job_start IS NOT NULL ORDER BY job_start DESC LIMIT 5`
  );
  console.log("Sample (jobs.job_start):");
  for (const r of sample) console.log(`  ${r.name}: ${r.before} -> ${r.after}`);

  if (!apply) {
    console.log("\nDry run. Re-run with --apply to write.");
    return;
  }
  await sql.transaction(fixStatements().map((s) => sql.query(s)));
  console.log(`\nApplied ${FIX_NAME}.`);
}

if (process.argv[1]?.endsWith("shift-times-to-new-york.ts")) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
