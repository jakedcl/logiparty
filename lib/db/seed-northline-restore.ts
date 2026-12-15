import { sql } from "drizzle-orm";
import type { db as DbType } from "@/lib/db";
import { NORTHLINE, seedOrg } from "@/lib/db/seed";
import { seedNorthlineCommercial, seedNorthlineRich } from "@/lib/db/seed-northline";

type Db = NonNullable<typeof DbType>;

const NORTHLINE_SLUG = "northline";

export async function wipeNorthlineOrganization(database: Db): Promise<void> {
  await database.execute(sql`
    DELETE FROM jobs j
    USING organizations o
    WHERE j.org_id = o.id AND o.slug = ${NORTHLINE_SLUG}
  `);
  await database.execute(sql`
    DELETE FROM organizations WHERE slug = ${NORTHLINE_SLUG}
  `);
}

export async function restoreNorthlineFixture(
  database: Db,
  passwordHash: string,
  reference: Date
): Promise<void> {
  const neonLike = async (
    strings: TemplateStringsArray,
    ...values: unknown[]
  ) => {
    await database.execute(sql(strings, ...values));
  };
  await seedOrg(neonLike, NORTHLINE, passwordHash);
  await seedNorthlineRich(neonLike, passwordHash, reference);
  await seedNorthlineCommercial(neonLike, reference);
}