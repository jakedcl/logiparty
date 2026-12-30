import { neon } from "@neondatabase/serverless";
import { NextResponse, type NextRequest } from "next/server";

const DB_TIMEOUT_MS = 5_000; // Leaves room for Neon to wake from idle.

async function databaseResponds(): Promise<boolean> {
  const url = process.env.DATABASE_URL;
  if (!url) return false;
  try {
    const sql = neon(url, {
      fetchOptions: { signal: AbortSignal.timeout(DB_TIMEOUT_MS) },
    });
    await sql`SELECT 1`;
    return true;
  } catch {
    // The error text can include the host name, so log only that it failed.
    console.error("[health] database check failed");
    return false;
  }
}

/**
 * `/api/health` proves the app is serving and never touches the database, so
 * an uptime monitor can poll it without keeping Neon awake.
 * `/api/health?check=db` also runs one query. See docs/how-it-works.md.
 */
export async function GET(request: NextRequest) {
  const deep = request.nextUrl.searchParams.get("check") === "db";
  const ok = !deep || (await databaseResponds());
  return NextResponse.json(
    { status: ok ? "ok" : "error" },
    { status: ok ? 200 : 503, headers: { "Cache-Control": "no-store" } }
  );
}
