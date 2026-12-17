import type { Pool, PoolClient } from "pg";

/**
 * Tagged-template SQL over node-postgres for local seed/scripts.
 * Matches the integration-test helper shape (`sql`…` and optional `.transaction`).
 */
export type LocalPostgresSql = {
  (strings: TemplateStringsArray, ...values: unknown[]): Promise<unknown[]>;
  transaction: (queries: DeferredLocalQuery[]) => Promise<unknown[]>;
};

type DeferredLocalQuery = {
  _text: string;
  _values: unknown[];
  then: Promise<unknown[]>["then"];
};

export async function connectLocalPostgres(
  connectionString: string
): Promise<{ sql: LocalPostgresSql; pool: Pool }> {
  const pgMod = await import("pg");
  const pool = new pgMod.default.Pool({ connectionString });

  function tagged(
    strings: TemplateStringsArray,
    ...values: unknown[]
  ): DeferredLocalQuery {
    let text = "";
    const params: unknown[] = [];
    for (let i = 0; i < strings.length; i++) {
      text += strings[i];
      if (i < values.length) {
        params.push(values[i]);
        text += `$${params.length}`;
      }
    }
    const run = (client?: PoolClient) => {
      const q = client
        ? client.query(text, params)
        : pool.query(text, params);
      return q.then((r) => r.rows);
    };
    return {
      _text: text,
      _values: params,
      then(onFulfilled, onRejected) {
        return run().then(onFulfilled, onRejected);
      },
    };
  }

  tagged.transaction = async (queries: DeferredLocalQuery[]) => {
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const results: unknown[] = [];
      for (const q of queries) {
        const res = await client.query(q._text, q._values);
        results.push(res.rows);
      }
      await client.query("COMMIT");
      return results;
    } catch (e) {
      await client.query("ROLLBACK");
      throw e;
    } finally {
      client.release();
    }
  };

  return { sql: tagged as unknown as LocalPostgresSql, pool };
}