/**
 * Concurrency check for the job writes that take stock or a vehicle, against a
 * real Postgres. Local only (local-neon refuses other hosts). On an empty
 * database, with migrations applied the same way:
 *
 *   export DATABASE_URL=postgres://localhost:55435/check
 *   npx tsx --import ./scripts/local-neon.ts scripts/run-migrations.ts
 *   npx tsx --import ./scripts/local-neon.ts scripts/job-locks-check.ts
 *
 * Creates its own org and deletes it at the end.
 */
import { randomUUID } from "crypto";
import { and, count, eq, sum } from "drizzle-orm";
import type { JobStatus } from "../lib/db/schema";

const ROUNDS = 10;
const DAY = 86_400_000;

async function main() {
  const { db } = await import("../lib/db");
  const schema = await import("../lib/db/schema");
  const { saveJobFields } = await import("../lib/jobs/activation");
  const locked = await import("../lib/jobs/locked-assignments");
  if (!db) throw new Error("DATABASE_URL required");
  const { jobs, jobInventoryLines, jobFleetAssignments, activityLogs } = schema;

  const results: string[] = [];
  const expect = (ok: boolean, label: string) =>
    results.push(`${ok ? "PASS" : "FAIL"} ${label}`);

  const stamp = Date.now();
  const [org] = await db
    .insert(schema.organizations)
    .values({ slug: `locks-${stamp}`, name: "Lock check" })
    .returning();
  const [user] = await db
    .insert(schema.users)
    .values({ email: `locks-${stamp}@test.test` })
    .returning();
  const [company] = await db
    .insert(schema.clientCompanies)
    .values({ orgId: org.id, name: "Lock check client" })
    .returning();
  const orgId = org.id;

  const makeItem = async () =>
    (
      await db!
        .insert(schema.clientInventoryItems)
        .values({
          orgId,
          clientCompanyId: company.id,
          sku: randomUUID(),
          name: "Bar",
          totalQuantity: 10,
        })
        .returning()
    )[0].id;
  const makeJob = async (status: JobStatus, loadOutEnd: Date | null = null) =>
    (
      await db!
        .insert(jobs)
        .values({
          orgId,
          clientCompanyId: company.id,
          name: "Lock check",
          status,
          loadOutEnd,
        })
        .returning()
    )[0];
  const activity = (jobId: string) => ({
    orgId,
    userId: user.id,
    jobId,
    action: "Lock check",
    entityType: "job",
    entityId: jobId,
  });
  const addLine = (jobId: string, itemId: string, quantityAssigned: number) =>
    locked.addInventoryLine({
      orgId,
      jobId,
      lineId: randomUUID(),
      itemType: "client",
      itemId,
      quantityAssigned,
      activity: activity(jobId),
    });
  const lineOf = async (jobId: string) =>
    (
      await db!
        .select()
        .from(jobInventoryLines)
        .where(eq(jobInventoryLines.jobId, jobId))
    )[0];
  const assigned = async (itemId: string) =>
    Number(
      (
        await db!
          .select({ n: sum(jobInventoryLines.quantityAssigned) })
          .from(jobInventoryLines)
          .where(eq(jobInventoryLines.clientItemId, itemId))
      )[0].n ?? 0
    );
  const logged = async (jobId: string) =>
    (
      await db!
        .select({ n: count() })
        .from(activityLogs)
        .where(eq(activityLogs.jobId, jobId))
    )[0].n;
  const wins = async (runs: Promise<unknown>[]) =>
    (await Promise.allSettled(runs)).filter((r) => r.status === "fulfilled")
      .length;
  /** Runs a race several times; `race` returns true when the outcome is right. */
  const always = async (label: string, race: () => Promise<boolean>) => {
    let good = 0;
    for (let i = 0; i < ROUNDS; i++) if (await race()) good++;
    expect(good === ROUNDS, `${label} (${good}/${ROUNDS} rounds)`);
  };

  try {
    await always("two live jobs adding 6 of 10 at once: one wins", async () => {
      const item = await makeItem();
      const [a, b] = [await makeJob("upcoming"), await makeJob("ready")];
      const won = await wins([addLine(a.id, item, 6), addLine(b.id, item, 6)]);
      const logs = (await logged(a.id)) + (await logged(b.id));
      return won === 1 && (await assigned(item)) === 6 && logs === 1;
    });

    await always("one job adding 6 of 10 twice at once: one wins", async () => {
      const item = await makeItem();
      const a = await makeJob("upcoming");
      const won = await wins([addLine(a.id, item, 6), addLine(a.id, item, 6)]);
      return won === 1 && (await assigned(item)) === 6;
    });

    await always("two live jobs raising 3 to 7 at once: one wins", async () => {
      const item = await makeItem();
      const pair = [await makeJob("upcoming"), await makeJob("upcoming")];
      for (const job of pair) await addLine(job.id, item, 3);
      const lines = await Promise.all(pair.map((job) => lineOf(job.id)));
      const won = await wins(
        lines.map((line) =>
          locked.changeInventoryLineQuantity({
            orgId,
            jobId: line.jobId,
            lineId: line.id,
            itemType: "client",
            itemId: item,
            quantityAssigned: 7,
            activity: activity(line.jobId),
          })
        )
      );
      return won === 1 && (await assigned(item)) === 10;
    });

    await always("two live jobs taking one truck at once: one wins", async () => {
      const [truck] = await db!
        .insert(schema.fleetVehicles)
        .values({ orgId, name: "Truck" })
        .returning();
      const pair = [await makeJob("upcoming"), await makeJob("upcoming")];
      const won = await wins(
        pair.map((job) =>
          locked.assignVehicle({
            orgId,
            jobId: job.id,
            fleetVehicleId: truck.id,
            activity: activity(job.id),
          })
        )
      );
      const rows = await db!
        .select()
        .from(jobFleetAssignments)
        .where(eq(jobFleetAssignments.fleetVehicleId, truck.id));
      return won === 1 && rows.length === 1;
    });

    // An ended live job holds nothing. Moving it forward takes its stock back.
    const past = new Date(Date.now() - DAY);
    const future = new Date(Date.now() + DAY);
    await always("ended job moved forward vs. add at once: one wins", async () => {
      const item = await makeItem();
      const ended = await makeJob("ready");
      await addLine(ended.id, item, 6);
      await db!.update(jobs).set({ loadOutEnd: past }).where(eq(jobs.id, ended.id));
      const other = await makeJob("upcoming");
      const won = await wins([
        saveJobFields({
          orgId,
          current: { ...ended, loadOutEnd: past },
          set: { status: "ready", loadOutEnd: future },
          activity: activity(ended.id),
        }),
        addLine(other.id, item, 6),
      ]);
      return won === 1;
    });

    const live = await makeJob("upcoming", future);
    await db.update(jobs).set({ status: "completed" }).where(eq(jobs.id, live.id));
    const stale = await wins([
      saveJobFields({
        orgId,
        current: live,
        set: { status: "upcoming", loadOutEnd: future },
        activity: activity(live.id),
      }),
    ]);
    const [after] = await db
      .select()
      .from(jobs)
      .where(and(eq(jobs.id, live.id), eq(jobs.orgId, orgId)));
    expect(
      stale === 0 && after.status === "completed" && (await logged(live.id)) === 0,
      "a save based on an outdated status is refused and not logged"
    );
  } finally {
    await db.delete(jobs).where(eq(jobs.orgId, orgId));
    await db.delete(schema.organizations).where(eq(schema.organizations.id, orgId));
    await db.delete(schema.users).where(eq(schema.users.id, user.id));
  }

  console.log(results.join("\n"));
  if (results.some((r) => r.startsWith("FAIL"))) process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
