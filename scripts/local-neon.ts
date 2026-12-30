/**
 * Preload that lets code using the Neon HTTP driver talk to a plain local
 * Postgres, one real connection per request, so concurrency checks are real.
 *
 *   DATABASE_URL=postgres://localhost:55435/check \
 *     npx tsx --import ./scripts/local-neon.ts scripts/job-locks-check.ts
 *
 * Refuses to load for anything but localhost.
 */
import { neonConfig } from "@neondatabase/serverless";
import { Pool, type PoolClient } from "pg";

const url = process.env.DATABASE_URL ?? "";
if (!["localhost", "127.0.0.1"].includes(url ? new URL(url).hostname : "")) {
  throw new Error("local-neon: DATABASE_URL must point at localhost");
}

type HttpQuery = { query: string; params?: unknown[] };

const pool = new Pool({ connectionString: url, max: 20, allowExitOnIdle: true });
/** Neon HTTP returns raw text; the driver parses types on its side. */
const rawText = { getTypeParser: () => (value: unknown) => value };

async function run(client: PoolClient, q: HttpQuery) {
  const res = await client.query({
    text: q.query,
    values: q.params ?? [],
    rowMode: "array",
    types: rawText as never,
  });
  return {
    command: res.command,
    rowCount: res.rowCount,
    fields: res.fields ?? [],
    rows: res.rows,
  };
}

neonConfig.fetchFunction = async (_url: string, init: { body: string }) => {
  const body = JSON.parse(init.body) as HttpQuery | { queries: HttpQuery[] };
  const client = await pool.connect();
  try {
    if (!("queries" in body)) return Response.json(await run(client, body));
    await client.query("BEGIN");
    const results = [];
    for (const q of body.queries) results.push(await run(client, q));
    await client.query("COMMIT");
    return Response.json({ results });
  } catch (err) {
    await client.query("ROLLBACK");
    const e = err as Error & { code?: string };
    return Response.json({ message: e.message, code: e.code }, { status: 400 });
  } finally {
    client.release();
  }
};
