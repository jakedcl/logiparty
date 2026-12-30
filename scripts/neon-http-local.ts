/**
 * Lets code written for Neon's HTTP driver run against a plain local Postgres,
 * so CI can exercise the real `lib/db` client without a Neon account.
 *
 *   DATABASE_URL=postgresql://postgres@localhost:55432/app \
 *     npx tsx --import ./scripts/neon-http-local.ts scripts/activation-check.ts
 *
 * The driver sends each query (or batch) as one fetch. This answers those
 * fetches with node-postgres: one connection per request, and one transaction
 * per batch, as Neon does. Any non-local host is refused.
 */
import pg from "pg";

type Query = { query: string; params?: unknown[] };

const pools = new Map<string, pg.Pool>();

function poolFor(connectionString: string): pg.Pool {
  const { hostname } = new URL(connectionString);
  if (hostname !== "localhost" && hostname !== "127.0.0.1") {
    throw new Error(`neon-http-local only talks to localhost, not ${hostname}`);
  }
  let pool = pools.get(connectionString);
  if (!pool) {
    pool = new pg.Pool({ connectionString, allowExitOnIdle: true });
    pools.set(connectionString, pool);
  }
  return pool;
}

async function run(client: pg.PoolClient, { query, params }: Query) {
  const result = await client.query({
    text: query,
    values: params ?? [],
    rowMode: "array",
    // The driver parses values itself, so hand back Postgres' raw text.
    types: { getTypeParser: () => (value: string) => value },
  });
  return {
    command: result.command,
    rowCount: result.rowCount,
    rows: result.rows,
    fields: result.fields,
  };
}

const realFetch = globalThis.fetch;

globalThis.fetch = async (input, init) => {
  const connectionString = new Headers(init?.headers).get(
    "Neon-Connection-String"
  );
  if (!connectionString) return realFetch(input, init);

  const body = JSON.parse(String(init?.body)) as Query | { queries: Query[] };
  const client = await poolFor(connectionString).connect();
  try {
    if (!("queries" in body)) return Response.json(await run(client, body));
    await client.query("BEGIN");
    try {
      const results = [];
      for (const query of body.queries) results.push(await run(client, query));
      await client.query("COMMIT");
      return Response.json({ results });
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    }
  } catch (error) {
    if (!(error instanceof pg.DatabaseError)) throw error;
    return Response.json(
      { ...error, message: error.message },
      { status: 400 }
    );
  } finally {
    client.release();
  }
};
