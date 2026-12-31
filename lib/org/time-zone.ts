import { cache } from "react";
import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { organizations } from "@/lib/db/schema";
import { DEFAULT_TIME_ZONE, isTimeZone } from "@/lib/time/zone";

/**
 * The workspace's time zone, looked up once per page render. Callers must pass
 * an orgId they already checked against the session.
 */
export const getOrgTimeZone = cache(async (orgId: string): Promise<string> => {
  if (!db) throw new Error("DATABASE_URL is not configured");
  const [org] = await db
    .select({ timeZone: organizations.timeZone })
    .from(organizations)
    .where(eq(organizations.id, orgId))
    .limit(1);
  const zone = org?.timeZone;
  return zone && isTimeZone(zone) ? zone : DEFAULT_TIME_ZONE;
});
