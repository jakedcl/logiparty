import { createHash } from "crypto";
import { render } from "@react-email/render";
import { marketingFromHeader } from "@/lib/email/from";
import { LogipartyLeadEmail } from "@/lib/email/templates/logiparty-lead";

type LeadEmailParams = {
  id: string;
  name: string;
  email: string;
  company?: string | null;
  message?: string | null;
};

/**
 * Notify Jake when someone requests access. `ok: false` means nobody was told
 * about the lead. Missing keys count as a failure in production; in development
 * the lead is only logged.
 */
export async function sendLeadNotification(
  params: LeadEmailParams
): Promise<{ ok: boolean; emailed: boolean }> {
  const apiKey = process.env.RESEND_API_KEY;
  const notifyTo = process.env.LEADS_NOTIFY_EMAIL?.trim();
  const from = marketingFromHeader();

  if (!apiKey || !notifyTo) {
    if (process.env.NODE_ENV === "production") {
      console.error(
        "[leads] RESEND_API_KEY or LEADS_NOTIFY_EMAIL is not set; nobody was notified of this lead"
      );
      return { ok: false, emailed: false };
    }
    console.log(
      "\n[dev] Marketing lead (no Resend notify):\n",
      JSON.stringify(params, null, 2),
      "\n"
    );
    return { ok: true, emailed: false };
  }

  const company = params.company?.trim() || "(not provided)";
  const message = params.message?.trim() || "(none)";
  const html = await render(
    LogipartyLeadEmail({
      name: params.name,
      email: params.email,
      company,
      message,
    })
  );

  const body = JSON.stringify({
    from,
    to: notifyTo,
    reply_to: params.email,
    subject: `Logiparty access request — ${params.name}`,
    html,
  });
  // Resend drops repeats of a sent key. The body hash lets an edited retry through.
  const bodyHash = createHash("sha256").update(body).digest("hex");

  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
      "Idempotency-Key": `lead/${params.id}/${bodyHash}`,
    },
    body,
  });

  if (!res.ok) {
    const text = await res.text();
    console.error("[leads] Resend notify failed:", text);
    return { ok: false, emailed: false };
  }
  return { ok: true, emailed: true };
}

