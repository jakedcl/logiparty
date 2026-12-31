import type { NeonHttpDatabase } from "drizzle-orm/neon-http";
import { scrubText } from "@/lib/monitoring/scrub";

/**
 * Database errors carry customer data: Drizzle lists every bound value in its
 * message, and Postgres echoes values in `detail` and in "invalid value"
 * messages. Next.js prints uncaught errors to the Vercel logs as they are, so
 * the values are removed here, before the error leaves the database client.
 * The query, error code, constraint name and stack trace stay.
 */
export function removeRowValues(error: unknown): unknown {
  for (let e = error; e instanceof Error; e = e.cause) {
    const fields = e as Error & Record<string, unknown>;
    let message = scrubText(e.message);
    // Class 22 is "bad value": the quoted part is what someone typed.
    if (String(fields.code ?? "").startsWith("22")) {
      message = message.replace(/"[\s\S]*"/, '"[removed]"');
    }
    // The stack starts with a copy of the message.
    if (e.stack) e.stack = e.stack.split(e.message || "\0").join(message);
    e.message = message;
    for (const key of ["params", "detail", "where", "internalQuery"]) {
      if (key in e) fields[key] = undefined;
    }
  }
  return error;
}

/** Applies `removeRowValues` to every query and batch of a Drizzle client. */
export function withPrivateErrors<T extends Record<string, unknown>>(
  database: NeonHttpDatabase<T>
) {
  const session = database._.session as unknown as {
    prepareQuery: (...args: unknown[]) => {
      execute: (...args: unknown[]) => Promise<unknown>;
    };
    batch: (queries: unknown) => Promise<unknown>;
  };
  const clean = (error: unknown) => {
    throw removeRowValues(error);
  };

  const prepareQuery = session.prepareQuery.bind(session);
  session.prepareQuery = (...args) => {
    const query = prepareQuery(...args);
    const execute = query.execute.bind(query);
    query.execute = (...values) => execute(...values).catch(clean);
    return query;
  };
  const batch = session.batch.bind(session);
  session.batch = (queries) => batch(queries).catch(clean);
}
