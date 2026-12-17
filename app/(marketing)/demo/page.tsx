import { redirect } from "next/navigation";
import { marketingPublicDemoOrigin } from "@/lib/marketing/northline-public-demo-link";

/** Apex `/demo` — send visitors to the hosted try-it demo (no duplicate tour page). */
export default function DemoPage() {
  redirect(marketingPublicDemoOrigin());
}