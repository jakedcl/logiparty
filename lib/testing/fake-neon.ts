import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { pg_trgm } from "@electric-sql/pglite/contrib/pg_trgm";

/**
 * Test-only: answers the app's Neon HTTP calls from an in-memory Postgres with
 * all migrations applied, and records Resend calls. Every other fetch throws,
 * so nothing leaves the machine. Call before importing `@/lib/db`.
 */
export async function installFakeNeon() {
  const pg = new PGlite({ extensions: { pg_trgm } });
  const dir = join(process.cwd(), "lib/db/migrations");
  for (const file of readdirSync(dir).sort()) {
    if (!file.endsWith(".sql")) continue;
    await pg.exec(readFileSync(join(dir, file), "utf8"));
  }

  process.env.DATABASE_URL = "postgresql://user:pass@db.test.invalid/test";
  process.env.AUTH_SECRET = "test-secret";

  const emails: { idempotencyKey: string | null; body: string }[] = [];
  const resend = { status: 200 };

  globalThis.fetch = async (url, init) => {
    const body = String(init?.body);
    if (String(url) === "https://api.resend.com/emails") {
      const idempotencyKey = new Headers(init?.headers).get("Idempotency-Key");
      emails.push({ idempotencyKey, body });
      return Response.json({}, { status: resend.status });
    }
    if (!String(url).includes("test.invalid")) {
      throw new Error(`Unexpected request in test: ${url}`);
    }
    type Query = { query: string; params: unknown[] };
    const request = JSON.parse(body) as Query & { queries?: Query[] };
    // Neon sends values back as raw text and the driver parses them.
    const parsers = new Proxy({}, { get: () => (value: string) => value });
    const answer = async (on: Pick<PGlite, "query">, q: Query) => {
      const result = await on.query(q.query, q.params, {
        rowMode: "array",
        parsers,
      });
      return {
        fields: result.fields,
        rows: result.rows,
        rowCount: result.affectedRows,
        command: "",
      };
    };
    try {
      const { queries } = request;
      if (!queries) return Response.json(await answer(pg, request));
      const results = await pg.transaction(async (tx) => {
        const all = [];
        for (const q of queries) all.push(await answer(tx, q));
        return all;
      });
      return Response.json({ results });
    } catch (err) {
      const { message, code, detail } = err as Error & {
        code?: string;
        detail?: string;
      };
      return Response.json({ message, code, detail }, { status: 400 });
    }
  };

  return { pg, emails, resend };
}
