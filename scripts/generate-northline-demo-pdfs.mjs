/**
 * Regenerates Northline walkthrough demo PDFs (ASCII text only; Helvetica).
 * Run: node scripts/generate-northline-demo-pdfs.mjs
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const outDir = path.join(__dirname, "../public/seed/documents");

/** Escape literal PDF strings (Type1 /WinAnsi-safe ASCII). */
function esc(s) {
  return s.replace(/\\/g, "\\\\").replace(/[()]/g, (c) => `\\${c.charCodeAt(0).toString(8)}`);
}

function makePdf(title, lines) {
  const contentLines = ["BT", "/F1 18 Tf", "72 750 Td", `(${esc(title)}) Tj`, "/F1 11 Tf"];
  for (const line of lines) {
    contentLines.push("0 -16 Td", `(${esc(line)}) Tj`);
  }
  contentLines.push("ET");
  const stream = contentLines.join("\n");
  const streamLen = Buffer.byteLength(stream, "utf8");
  const parts = [];
  const offsets = [0];
  const push = (s) => {
    parts.push(s);
  };
  push("%PDF-1.4\n");
  const obj = (n, body) => {
    offsets[n] = Buffer.byteLength(parts.join(""), "utf8");
    push(`${n} 0 obj\n${body}\nendobj\n`);
  };
  obj(1, "<< /Type /Catalog /Pages 2 0 R >>");
  obj(2, "<< /Type /Pages /Kids [3 0 R] /Count 1 >>");
  obj(
    3,
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>"
  );
  obj(4, `<< /Length ${streamLen} >>\nstream\n${stream}\nendstream`);
  obj(5, "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>");
  const xrefPos = Buffer.byteLength(parts.join(""), "utf8");
  push("xref\n0 6\n");
  push("0000000000 65535 f \n");
  for (let i = 1; i <= 5; i++) {
    push(`${String(offsets[i]).padStart(10, "0")} 00000 n \n`);
  }
  push("trailer\n<< /Size 6 /Root 1 0 R >>\n");
  push(`startxref\n${xrefPos}\n`);
  push("%%EOF\n");
  return Buffer.from(parts.join(""), "utf8");
}

const docs = {
  "waterfront-coi.pdf": makePdf("Certificate of Insurance", [
    "Northline Logistics LLC",
    "Event: Waterfront Festival",
    "Named insured: Northline Logistics LLC",
    "General liability: $2,000,000 per occurrence",
    "Additional insured: Hudson River Events LLC",
    "Policy period: 01/01/2026 - 12/31/2026",
    "Carrier: Metropolitan General Insurance Co.",
    "Certificate holder: Hudson River Events LLC",
  ]),
  "javits-marshaling-map.pdf": makePdf("Javits Center - Marshaling Map", [
    "Job: Javits Vendor Alley",
    "Gate: 34th Street service entrance",
    "Marshaling lane: B, vendor alley",
    "Unload bay: A-12, east hall",
    "Check-in: NL dispatch desk, 06:30 load-in",
    "No idling past 10 min in lane B",
    "Contact: Morgan Hale - dispatch",
  ]),
  "harbor-showroom-floorplan.pdf": makePdf("Harbor Co. - Showroom Floorplan", [
    "Job: Showroom Load-In",
    "Level 2 - SoHo flagship",
    "Freight elevator: bank C, max 48 in crate",
    "Staged risers: zone R-2, north window wall",
    "Mirror panels: zone M-1, avoid direct sun",
    "Load-in window: 07:00 - 09:00",
    "POC: Sam Rivera, Harbor Co.",
  ]),
  "summit-campus-load-in.pdf": makePdf("Summit Brands - Campus Load-In", [
    "Job: Campus Pop-Up",
    "University quad - lot D staging",
    "Route: warehouse - FDR - campus gate 3",
    "Dock time: 08:15, 15-minute unload slot",
    "Kit: coolers, highboys, activation bar",
    "Strike: same day 18:00",
    "POC: Alex Chen, Summit Brands",
  ]),
};

fs.mkdirSync(outDir, { recursive: true });
const sizes = {};
for (const [name, buf] of Object.entries(docs)) {
  fs.writeFileSync(path.join(outDir, name), buf);
  sizes[name] = buf.length;
  console.log(name, buf.length);
}
console.log(JSON.stringify(sizes, null, 2));