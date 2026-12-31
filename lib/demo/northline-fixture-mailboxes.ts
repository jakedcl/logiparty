import { NORTHLINE } from "@/lib/db/seed";
import { NORTHLINE_EXTRA_CLIENTS } from "@/lib/db/seed-northline-data";

/** Harbor Co. is seeded in seedNorthlineRich, not NORTHLINE.people. */
const NORTHLINE_HARBOR_EMAILS = ["sam@harbor.test"] as const;

/** Every mailbox the Northline seed writes, before per-instance suffixes. */
export function listNorthlineFixtureEmails(): string[] {
  const emails = new Set<string>();
  for (const person of NORTHLINE.people) emails.add(person.email.toLowerCase());
  for (const email of NORTHLINE_HARBOR_EMAILS) emails.add(email);
  for (const client of NORTHLINE_EXTRA_CLIENTS) {
    for (const contact of client.contacts) {
      emails.add(contact.email.toLowerCase());
    }
  }
  return [...emails].sort();
}

export function listNorthlineFixtureDomains(): string[] {
  const domains = new Set<string>();
  for (const email of listNorthlineFixtureEmails()) {
    const at = email.indexOf("@");
    if (at > 0) domains.add(email.slice(at + 1));
  }
  return [...domains].sort();
}
