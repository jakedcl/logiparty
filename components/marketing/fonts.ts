import { IBM_Plex_Sans, Inter } from "next/font/google";

/** Inter variable (incl. 500) for the app shell. */
export const marketingFont = Inter({
  subsets: ["latin"],
  variable: "--font-marketing",
  display: "swap",
});

/** Public site only (homepage, pricing, legal, workspace sign-in). */
export const siteFont = IBM_Plex_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-site",
  display: "swap",
});
