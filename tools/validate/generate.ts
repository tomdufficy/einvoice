// Writes, per test case, an XRechnung file to out/xrechnung/ and a ZUGFeRD PDF to out/zugferd/.
// Run with: npx vite-node tools/validate/generate.ts
// Plus one case read from a made-up workbook in finance's Excel layout, so the reader is checked end to end.
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { cases as modelCases } from "../../fixtures/cases";
import { teilrechnungXlsx } from "../../fixtures/finance-xlsx";
import { readInvoiceXlsx } from "../../packages/excel/src";
import { hasBlockingIssues, toXRechnungUbl, toZugferdCii, validate } from "../../packages/core/src";
import { buildZugferdPdf } from "../../packages/pdf/src";

const cases = { ...modelCases, "teilrechnung-aus-excel": readInvoiceXlsx(teilrechnungXlsx()).invoice };

const out = new URL("./out/", import.meta.url);
rmSync(out, { recursive: true, force: true });
for (const d of ["xrechnung", "zugferd"]) mkdirSync(new URL(`${d}/`, out), { recursive: true });

const asset = (f: string) => new Uint8Array(readFileSync(new URL(`../../packages/pdf/assets/${f}`, import.meta.url)));
const assets = {
  fontRegular: asset("Inter_400Regular.ttf"),
  fontBold: asset("Inter_600SemiBold.ttf"),
  iccProfile: asset("sRGB_IEC61966_2_1.icc"),
};

for (const [name, invoice] of Object.entries(cases)) {
  for (const target of ["xrechnung", "zugferd"] as const) {
    const issues = validate(invoice, target);
    if (hasBlockingIssues(issues)) throw new Error(`${name} (${target}): ${JSON.stringify(issues)}`);
  }
  writeFileSync(new URL(`xrechnung/${name}.xml`, out), toXRechnungUbl(invoice));
  writeFileSync(new URL(`zugferd/${name}.pdf`, out), await buildZugferdPdf(invoice, toZugferdCii(invoice), assets));
  console.log(`wrote ${name}`);
}

// One PDF with a logo (the app icon, a PNG with transparency) to check images stay PDF/A-3 valid.
const logo = { type: "png" as const, bytes: new Uint8Array(readFileSync(new URL("../../apps/web/public/icon-512.png", import.meta.url))) };
const inv = cases["rechnung"]!;
writeFileSync(new URL("zugferd/rechnung-mit-logo.pdf", out), await buildZugferdPdf(inv, toZugferdCii(inv), { ...assets, logo }));
console.log("wrote rechnung-mit-logo");

// A logo as the app's logo clean-up saves it (a synthetic CMYK JPEG redrawn by the browser as an sRGB PNG), filling the box.
const cleaned = { type: "png" as const, bytes: new Uint8Array(readFileSync(new URL("../../fixtures/logo-cleaned.png", import.meta.url))) };
writeFileSync(new URL("zugferd/rechnung-mit-logo-bereinigt.pdf", out), await buildZugferdPdf(inv, toZugferdCii(inv), { ...assets, logo: cleaned }));
console.log("wrote rechnung-mit-logo-bereinigt");

// One PDF with awkward text (control characters, emoji, other scripts, many lines) to check it stays PDF/A-3 valid.
const odd = "Zeile\u0001mit\u0007Steuerzeichen\tTab 😀 中文 Ω “Anführung” – " + "sehr lange Beschreibung ".repeat(30);
const stress = { ...inv, number: "2027-9999", notes: [odd],
  buyer: { ...inv.buyer, name: "Kunde\nmit Zeilenumbruch & <Sonderzeichen>" },
  lines: Array.from({ length: 120 }, (_, i) => ({ ...inv.lines[0]!, id: String(i + 1), description: i % 10 ? `Position ${i + 1}` : odd })) };
writeFileSync(new URL("zugferd/sonderzeichen.pdf", out), await buildZugferdPdf(stress, toZugferdCii(stress), assets));
writeFileSync(new URL("xrechnung/sonderzeichen.xml", out), toXRechnungUbl(stress));
console.log("wrote sonderzeichen");
