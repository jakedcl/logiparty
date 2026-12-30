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
    const { query, params } = JSON.parse(body);
    try {
      // Neon sends values back as raw text and the driver parses them.
      const raw = new Proxy({}, { get: () => (value: string) => value });
      const result = await pg.query(query, params, {
        rowMode: "array",
        parsers: raw,
      });
      return Response.json({
        fields: result.fields,
        rows: result.rows,
        rowCount: result.affectedRows,
        command: "",
      });
    } catch (err) {
      const { message, code } = err as Error & { code?: string };
      return Response.json({ message, code }, { status: 400 });
    }
  };

  return { pg, emails, resend };
}
