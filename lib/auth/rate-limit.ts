import { createHmac } from "node:crypto";
import { sql } from "drizzle-orm";
import { headers } from "next/headers";
import { db } from "@/lib/db";

/**
 * Fixed-window limits shared by all serverless instances (`rate_limits` table,
 * migration 0043). If the table is missing or the database errors, each
 * instance counts in its own memory instead: sign-in keeps working, but a
 * database problem never turns the limits off.
 */
type Limit = { scope: string; max: number; windowSeconds: number };

const MINUTE = 60;
const LOGIN: Limit = { scope: "login", max: 8, windowSeconds: 15 * MINUTE };
/** Failed tries only (successes are given back), so a shared office IP is fine. */
const LOGIN_IP: Limit = {
  scope: "login-ip",
  max: 100,
  windowSeconds: 15 * MINUTE,
};
const RESET: Limit = { scope: "reset", max: 5, windowSeconds: 15 * MINUTE };
/** Per IP across all emails; high enough for a shared office. */
const RESET_IP: Limit = {
  scope: "reset-ip",
  max: 20,
  windowSeconds: 15 * MINUTE,
};
const LEAD: Limit = { scope: "lead", max: 3, windowSeconds: 60 * MINUTE };
const LEAD_IP: Limit = { scope: "lead-ip", max: 10, windowSeconds: 60 * MINUTE };

/** Keyed hash, so stored keys can't be matched to a guessed email or IP. */
function keyFor(limit: Limit, ...parts: string[]): string {
  return createHmac("sha256", process.env.AUTH_SECRET ?? "")
    .update(JSON.stringify([limit.scope, ...parts.map((p) => p.toLowerCase())]))
    .digest("hex");
}

type Bucket = { count: number; resetAt: number };
const buckets = new Map<string, Bucket>();

function consumeInMemory(limit: Limit, key: string): boolean {
  const now = Date.now();
  if (buckets.size >= 500) {
    for (const [k, bucket] of buckets) {
      if (bucket.resetAt <= now) buckets.delete(k);
    }
  }
  const existing = buckets.get(key);
  if (!existing || existing.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + limit.windowSeconds * 1000 });
    return true;
  }
  existing.count += 1;
  return existing.count <= limit.max;
}

function logDbError(action: string, err: unknown) {
  // Drizzle's message includes query parameters; log the driver's error only.
  const cause = err instanceof Error && err.cause ? err.cause : err;
  console.error(
    `[rate-limit] ${action} failed:`,
    cause instanceof Error ? cause.message : "unknown error"
  );
}

async function consume(limit: Limit, ...parts: string[]): Promise<boolean> {
  const key = keyFor(limit, ...parts);
  if (!db) return consumeInMemory(limit, key);

  let count: number;
  try {
    // One statement: the row lock makes simultaneous attempts count one by one.
    const result = await db.execute<{ count: number }>(sql`
      INSERT INTO rate_limits (key, count, expires_at)
      VALUES (${key}, 1, now() + make_interval(secs => ${limit.windowSeconds}))
      ON CONFLICT (key) DO UPDATE SET
        count = CASE WHEN rate_limits.expires_at <= now()
          THEN 1 ELSE rate_limits.count + 1 END,
        expires_at = CASE WHEN rate_limits.expires_at <= now()
          THEN EXCLUDED.expires_at ELSE rate_limits.expires_at END
      RETURNING count
    `);
    count = Number(result.rows[0].count);
  } catch (err) {
    logDbError("count (using this instance's memory instead)", err);
    return consumeInMemory(limit, key);
  }

  if (count === 1) await deleteExpired();
  return count <= limit.max;
}

/**
 * Runs when a window starts. Every row comes from such a start, so removing a
 * few each time keeps the table small without a cron job.
 */
async function deleteExpired() {
  try {
    await db?.execute(sql`
      DELETE FROM rate_limits WHERE key IN (
        SELECT key FROM rate_limits WHERE expires_at <= now()
        LIMIT 20 FOR UPDATE SKIP LOCKED
      )
    `);
  } catch (err) {
    logDbError("cleanup", err);
  }
}

/**
 * Visitor IP as set by Vercel, which overwrites any value the client sends.
 * Null outside Vercel (or outside a request); per-IP limits are then skipped.
 */
async function clientIp(): Promise<string | null> {
  try {
    return (await headers()).get("x-vercel-forwarded-for")?.trim() || null;
  } catch {
    return null;
  }
}

export async function loginAllowed(
  orgSlug: string,
  email: string,
  ip?: string | null
): Promise<boolean> {
  const from = ip === undefined ? await clientIp() : ip;
  // IP first: once an IP is blocked it can't use up anyone's account tries.
  if (from && !(await consume(LOGIN_IP, from))) return false;
  return consume(LOGIN, orgSlug, email);
}

export async function clearLoginAttempts(orgSlug: string, email: string) {
  const key = keyFor(LOGIN, orgSlug, email);
  buckets.delete(key);
  try {
    await db?.execute(sql`DELETE FROM rate_limits WHERE key = ${key}`);
  } catch (err) {
    logDbError("clear", err);
  }
}

/**
 * Clears the account's tries and gives the IP back this one try. The IP count
 * is not cleared, or one valid login would reset it for someone guessing.
 */
export async function recordLoginSuccess(
  orgSlug: string,
  email: string,
  ip?: string | null
) {
  await clearLoginAttempts(orgSlug, email);

  const from = ip === undefined ? await clientIp() : ip;
  if (!from) return;
  const key = keyFor(LOGIN_IP, from);
  const bucket = buckets.get(key);
  if (bucket && bucket.count > 0) bucket.count -= 1;
  try {
    await db?.execute(
      sql`UPDATE rate_limits SET count = count - 1 WHERE key = ${key} AND count > 0`
    );
  } catch (err) {
    logDbError("give back", err);
  }
}

export async function passwordResetAllowed(
  orgSlug: string,
  email: string,
  ip?: string | null
): Promise<boolean> {
  const from = ip === undefined ? await clientIp() : ip;
  if (from && !(await consume(RESET_IP, from))) return false;
  return consume(RESET, orgSlug, email);
}

export async function leadAllowed(
  email: string,
  ip?: string | null
): Promise<boolean> {
  const from = ip === undefined ? await clientIp() : ip;
  if (from && !(await consume(LEAD_IP, from))) return false;
  return consume(LEAD, email);
}
