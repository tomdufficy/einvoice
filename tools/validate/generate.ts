// Writes one XRechnung file per test case into tools/validate/out/. Run with: npx vite-node tools/validate/generate.ts
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { cases } from "../../fixtures/cases";
import { hasBlockingIssues, toXRechnungUbl, validate } from "../../packages/core/src";

const out = new URL("./out/", import.meta.url);
rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
for (const [name, invoice] of Object.entries(cases)) {
  const issues = validate(invoice, "xrechnung");
  if (hasBlockingIssues(issues)) throw new Error(`${name}: ${JSON.stringify(issues)}`);
  writeFileSync(new URL(`${name}.xml`, out), toXRechnungUbl(invoice));
  console.log(`wrote ${name}.xml`);
}
