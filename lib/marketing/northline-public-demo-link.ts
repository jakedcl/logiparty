/** CTA target for the hosted public Northline try-it demo, when configured. */
export function northlinePublicDemoLaunchHref(): string | null {
  const origin = process.env.NEXT_PUBLIC_NORTHLINE_PUBLIC_DEMO_ORIGIN?.trim();
  if (!origin) return null;
  return `${origin.replace(/\/$/, "")}/demo/launch`;
}