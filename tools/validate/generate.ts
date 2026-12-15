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
