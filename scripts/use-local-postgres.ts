import { neonConfig } from "@neondatabase/serverless";
import pg from "pg";

type HttpQuery = { query: string; params: unknown[] };

/**
 * Lets scripts run the app's real Neon HTTP client against a plain local
 * Postgres: answers its fetch calls in-process with node-postgres. A batch runs
 * in one transaction on its own connection, as on Neon, so races are real.
 * Does nothing unless DATABASE_URL points at this machine. Call it before
 * importing lib/db. Returns a function that closes the connections.
 */
export function useLocalPostgres(): () => Promise<void> {
  const url = process.env.DATABASE_URL;
  const local =
    url && ["localhost", "127.0.0.1"].includes(new URL(url).hostname);
  if (!local) return async () => {};

  const pool = new pg.Pool({ connectionString: url, max: 20 });
  const raw = { getTypeParser: () => (value: unknown) => value };

  async function run(client: pg.PoolClient, q: HttpQuery) {
    const r = await client.query({
      text: q.query,
      values: q.params,
      rowMode: "array",
      types: raw as unknown as pg.CustomTypesConfig,
    });
    return {
      command: r.command,
      rowCount: r.rowCount,
      rowAsArray: true,
      fields: r.fields,
      rows: r.rows,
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
      await client.query("ROLLBACK").catch(() => {});
      const e = err as { message: string; code?: string };
      return Response.json({ message: e.message, code: e.code }, { status: 400 });
    } finally {
      client.release();
    }
  };
  return () => pool.end();
}
