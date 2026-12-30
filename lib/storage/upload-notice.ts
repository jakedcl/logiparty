import { headers } from "next/headers";
import { isNorthlinePublicDemoHost } from "@/lib/org/subdomain";

export const DEMO_UPLOADS_OFF_NOTICE =
  "Sample photos shown. Uploading is turned off in the demo.";

export async function isNorthlinePublicDemoRequest(): Promise<boolean> {
  const h = await headers();
  const host = h.get("host") ?? "";
  const hostname = host.split(":")[0].toLowerCase().replace(/\.$/, "");
  return isNorthlinePublicDemoHost(hostname);
}

export function fileUploadDisabledMessage(publicDemo: boolean): string {
  if (publicDemo) {
    return DEMO_UPLOADS_OFF_NOTICE;
  }
  return "File uploads are not available right now. Everything else on this job still works.";
}

export function photoUploadDisabledMessage(publicDemo: boolean): string {
  if (publicDemo) {
    return DEMO_UPLOADS_OFF_NOTICE;
  }
  return "Photo uploads are not available right now.";
}

export async function fileUploadDisabledMessageForRequest(): Promise<string> {
  return fileUploadDisabledMessage(await isNorthlinePublicDemoRequest());
}

export async function photoUploadDisabledMessageForRequest(): Promise<string> {
  return photoUploadDisabledMessage(await isNorthlinePublicDemoRequest());
}
