"use server";

import { randomUUID } from "crypto";
import { z } from "zod";
import { leadAllowed } from "@/lib/auth/rate-limit";
import { db } from "@/lib/db";
import { marketingLeads } from "@/lib/db/schema";
import { sendLeadNotification } from "@/lib/email/send-lead-notification";

const leadSchema = z.object({
  /** Made once per form by the browser, so a resend updates the same lead. */
  submissionId: z.uuid().optional(),
  name: z.string().trim().min(1).max(120),
  email: z.string().trim().email().max(254),
  company: z.string().trim().max(160).optional(),
  message: z.string().trim().max(2000).optional(),
  /** Honeypot: hidden from people, so only bots fill it in. */
  referralCode: z.string().optional(),
});

export type SubmitLeadResult =
  | { ok: true }
  | { ok: false; error: string };

export async function submitMarketingLead(
  input: z.infer<typeof leadSchema>
): Promise<SubmitLeadResult> {
  const parsed = leadSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: "Please check the form and try again." };
  }

  const data = parsed.data;
  if (data.referralCode) {
    console.warn("[leads] honeypot filled; submission ignored");
    // Never "Thanks": a browser may have filled the field for a real person.
    return {
      ok: false,
      error: "Your request was not delivered. Email hello@logiparty.com instead.",
    };
  }

  if (!(await leadAllowed(data.email))) {
    return {
      ok: false,
      error: "Too many requests. Try again later or email hello@logiparty.com.",
    };
  }

  const id = data.submissionId ?? randomUUID();
  const lead = {
    name: data.name,
    email: data.email.toLowerCase(),
    company: data.company || null,
    message: data.message || null,
  };

  try {
    if (db) {
      await db
        .insert(marketingLeads)
        .values({ id, ...lead })
        .onConflictDoUpdate({ target: marketingLeads.id, set: lead });
    }

    const { ok } = await sendLeadNotification({ id, ...lead });
    if (!ok) {
      return {
        ok: false,
        error:
          "We couldn’t deliver your request. Try again or email hello@logiparty.com.",
      };
    }

    return { ok: true };
  } catch (err) {
    console.error("[leads] submit failed:", err);
    return {
      ok: false,
      error: "Something went wrong. Email hello@logiparty.com instead.",
    };
  }
}
