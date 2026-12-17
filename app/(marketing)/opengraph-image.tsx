import { ImageResponse } from "next/og";
import { MarketingOgLayout } from "@/components/marketing/marketing-og-layout";

export const runtime = "edge";
export const alt =
  "Logiparty — from receiving to strike return, one warehouse workspace";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpengraphImage() {
  return new ImageResponse(<MarketingOgLayout />, { ...size });
}
