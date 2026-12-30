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
  const { cancelLiveJob } = await import("../lib/jobs/cancel");
  const { deleteInventoryLineRecord, deleteJobRecord } = await import("../lib/jobs/delete");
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
    // Cancelling.
    const cancel = (jobId: string) =>
      cancelLiveJob({
        orgId,
        jobId,
        jobName: "Lock check",
        fromStatus: "upcoming",
        actorUserId: user.id,
        reason: "Rain",
      });
    const load = async (jobId: string, quantityLoaded: number) =>
      locked.setLineQuantityLoaded({
        orgId,
        jobId,
        lineId: (await lineOf(jobId)).id,
        quantityLoaded,
        activity: activity(jobId),
      });
    const refusal = async (run: Promise<unknown>) =>
      run.then(() => "", (err: Error) => err.message);
    const statusOf = async (jobId: string) =>
      (await db!.select().from(jobs).where(eq(jobs.id, jobId)))[0].status;

    const item = await makeItem();
    const [truck] = await db
      .insert(schema.fleetVehicles)
      .values({ orgId, name: "Truck" })
      .returning();
    const takeTruck = (jobId: string) =>
      locked.assignVehicle({
        orgId,
        jobId,
        fleetVehicleId: truck.id,
        activity: activity(jobId),
      });
    const off = await makeJob("upcoming");
    const next = await makeJob("upcoming");
    await addLine(off.id, item, 10);
    await takeTruck(off.id);

    await load(off.id, 4);
    expect(
      /4 units are still loaded or out/.test(await refusal(cancel(off.id))) &&
        (await statusOf(off.id)) === "upcoming",
      "cancel is refused while units are loaded or out"
    );
    await db
      .update(jobInventoryLines)
      .set({ quantityReturned: 3, quantityMissing: 1 })
      .where(eq(jobInventoryLines.jobId, off.id));
    await cancel(off.id);
    const [entry] = await db
      .select()
      .from(activityLogs)
      .where(
        and(
          eq(activityLogs.jobId, off.id),
          eq(activityLogs.action, 'Cancelled job "Lock check"')
        )
      );
    expect(
      (await statusOf(off.id)) === "cancelled" &&
        entry?.metadata?.reason === "Rain",
      "cancel works once everything is accounted for, and logs the reason"
    );
    await addLine(next.id, item, 10);
    await takeTruck(next.id);
    expect(true, "its stock and truck are free for another job at once");

    expect(
      (await refusal(addLine(off.id, await makeItem(), 1))) !== "" &&
        (await refusal(load(off.id, 5))) !== "" &&
        (await refusal(cancel(off.id))) ===
          "Only upcoming or ready jobs can be cancelled",
      "a cancelled job takes no new lines, loading or second cancel"
    );
    for (const status of ["draft", "completed", "denied"] as const) {
      const job = await makeJob(status);
      expect((await refusal(cancel(job.id))) !== "", `a ${status} job can't be cancelled`);
    }

    await always("loading vs. cancelling at once: one wins", async () => {
      const job = await makeJob("ready");
      await addLine(job.id, await makeItem(), 5);
      const won = await wins([load(job.id, 5), cancel(job.id)]);
      const loaded = (await lineOf(job.id)).quantityLoaded;
      const status = await statusOf(job.id);
      return won === 1 && (status === "cancelled") === (loaded === 0);
    });

    // Goods still out also block completing, ending early, removing and deleting.
    const remove = (jobId: string) =>
      deleteJobRecord({ orgId, jobId, jobName: "Lock check", actorUserId: user.id });
    const removeLine = async (jobId: string) =>
      deleteInventoryLineRecord({ orgId, jobId, lineId: (await lineOf(jobId)).id, actorUserId: user.id });
    const save = (current: Awaited<ReturnType<typeof makeJob>>, status: JobStatus, loadOutEnd: Date | null) =>
      saveJobFields({ orgId, current, set: { status, loadOutEnd }, activity: activity(current.id) });
    const out = await makeJob("ready", future);
    await addLine(out.id, await makeItem(), 5);
    await load(out.id, 5);
    const loggedBefore = await logged(out.id);
    const blocked = /5 units are still loaded or out/;
    expect(blocked.test(await refusal(save(out, "completed", future))), "completing is refused while goods are out");
    expect(blocked.test(await refusal(save(out, "ready", past))), "ending load-out in the past is refused while goods are out");
    expect(blocked.test(await refusal(removeLine(out.id))), "removing a line is refused while its goods are out");
    expect(blocked.test(await refusal(remove(out.id))), "deleting is refused while goods are out");
    expect((await statusOf(out.id)) === "ready" && (await logged(out.id)) === loggedBefore, "refused changes write nothing");
    const longer = new Date(Date.now() + 3 * DAY);
    expect((await refusal(save(out, "ready", longer))) === "", "a job can run longer while goods are out");
    await db.update(jobInventoryLines).set({ quantityReturned: 5 }).where(eq(jobInventoryLines.jobId, out.id));
    expect((await refusal(save({ ...out, loadOutEnd: longer }, "completed", longer))) === "" && (await statusOf(out.id)) === "completed", "completing works once everything is back");
    expect((await refusal(removeLine(out.id))) === "" && (await refusal(remove(out.id))) === "", "so do removing and deleting");
    expect((await refusal(remove(out.id))) === "Job not found", "a deleted job is gone");

    await always("loading vs. completing at once: goods never out on a completed job", async () => {
      const job = await makeJob("ready", future);
      await addLine(job.id, await makeItem(), 5);
      await wins([load(job.id, 5), save(job, "completed", future)]);
      return (await statusOf(job.id)) !== "completed" || (await lineOf(job.id)).quantityLoaded === 0;
    });
    await always("loading vs. deleting at once: one wins", async () => {
      const job = await makeJob("ready");
      await addLine(job.id, await makeItem(), 5);
      return (await wins([load(job.id, 5), remove(job.id)])) === 1;
    });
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
