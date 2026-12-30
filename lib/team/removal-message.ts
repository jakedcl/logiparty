const MAX_JOB_NAMES = 5;

/** Confirm text for removing a team member, including the jobs they come off. */
export function memberRemovalMessage(args: {
  name: string;
  openJobs: readonly string[];
  isClient: boolean;
}): string {
  const { name, openJobs, isClient } = args;
  const lines = [
    `Remove ${name} from the team?`,
    isClient
      ? "They lose staff access right away. They are also a client contact, so they keep the client portal. Remove them on the Clients page to end that too."
      : "They are signed out and lose access right away, and any pending invite is cancelled.",
  ];
  if (openJobs.length > 0) {
    const shown = openJobs.slice(0, MAX_JOB_NAMES).join(", ");
    const more = openJobs.length - MAX_JOB_NAMES;
    lines.push(
      `They come off ${openJobs.length} open job${openJobs.length === 1 ? "" : "s"} as crew or job lead: ${shown}${more > 0 ? ` and ${more} more` : ""}. Job statuses don't change, so check who covers them.`
    );
  }
  lines.push("Past jobs, logged hours, activity and invoices are kept.");
  return lines.join("\n\n");
}
