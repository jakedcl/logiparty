import { LogipartyArtwork } from "@/components/brand/logiparty-artwork";
import { BRAND } from "@/lib/brand/identity";

/** Open Graph / Twitter card layout for the marketing site (1200 × 630). */
export function MarketingOgLayout() {
  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        width: "100%",
        height: "100%",
        padding: 56,
        background: BRAND.paper,
        color: BRAND.ink,
        fontFamily: "sans-serif",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <LogipartyArtwork height={64} wordmark decorative />
        <div style={{ display: "flex", width: 22, height: 22, background: BRAND.coral }} />
      </div>
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          fontSize: 72,
          fontWeight: 700,
          letterSpacing: "-0.045em",
          lineHeight: 1.08,
        }}
      >
        <span>From receiving to strike return</span>
        <span>— one warehouse workspace.</span>
      </div>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          paddingTop: 24,
          borderTop: "1px solid #D7DCD9",
          fontSize: 22,
          color: BRAND.cobalt,
        }}
      >
        <span>Receive · Dispatch · Storage billing · Client portal</span>
        <span>logiparty.com</span>
      </div>
    </div>
  );
}