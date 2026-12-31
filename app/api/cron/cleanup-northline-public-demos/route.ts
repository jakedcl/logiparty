import { NextResponse } from "next/server";
import { cleanupIdleNorthlinePublicDemos } from "@/lib/northline-sandbox/cleanup";

/** Seconds. The cleanup stops itself well before this. */
export const maxDuration = 300;

/**
 * Remove idle per-visitor Northline public demo copies (sandbox database only).
 * Authorization: Bearer <CRON_SECRET> when CRON_SECRET is set.
 */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (process.env.VERCEL_ENV === "production" && !secret) {
    return NextResponse.json({ error: "Cron not configured" }, { status: 503 });
  }
  if (secret) {
    const auth = request.headers.get("authorization");
    if (auth !== `Bearer ${secret}`) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
  }

  const result = await cleanupIdleNorthlinePublicDemos();
  return NextResponse.json({ ok: true, ...result });
}