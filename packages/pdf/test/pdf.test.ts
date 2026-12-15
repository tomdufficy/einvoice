/// <reference types="node" />
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { sampleInvoice, toZugferdCii, type Invoice } from "@einvoice/core";
import fontkit from "@pdf-lib/fontkit";
import charset from "../../core/src/pdf-charset.json";
import { buildZugferdPdf } from "../src";

const asset = (f: string) => new Uint8Array(readFileSync(new URL(`../assets/${f}`, import.meta.url)));
const assets = { fontRegular: asset("Inter_400Regular.ttf"), fontBold: asset("Inter_600SemiBold.ttf"), iccProfile: asset("sRGB_IEC61966_2_1.icc") };

describe("ZUGFeRD PDF with unusual input", () => {
  it("copes with control characters, emoji, other scripts, long text and many lines", async () => {
    const weird = "Zeile\u0001mit\u0007Steuerzeichen\tTab 😀 中文 Ω “Anführung” – " + "sehr lange Beschreibung ".repeat(30);
    const inv: Invoice = {
      ...structuredClone(sampleInvoice),
      buyer: { ...sampleInvoice.buyer, name: "Kunde\nmit Zeilenumbruch & <Sonderzeichen>" },
      lines: Array.from({ length: 120 }, (_, i) => ({ ...sampleInvoice.lines[0]!, id: String(i + 1), description: i % 10 ? `Position ${i + 1}` : weird })),
      notes: [weird],
    };
    const xml = toZugferdCii(inv);
    expect(xml).not.toMatch(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/);
    const pdf = await buildZugferdPdf(inv, xml, assets);
    expect(pdf.length).toBeGreaterThan(10_000);
  });
});

describe("trimmed fonts", () => {
  const chars = charset.ranges.flatMap(([a, b]) => {
    const out: string[] = [];
    for (let c = parseInt(a!, 16); c <= parseInt(b!, 16); c++) out.push(String.fromCodePoint(c));
    return out;
  }).join("");
  // Sequences that trigger Inter's alternates and ligatures: case brackets and dashes, arrows, fractions, fi/fl.
  const samples = [chars, "(AE) [NR] {X} H-H H–H H—H -> <- => 1/2 fi fl ff 'A' \"A\" «A» ‹A› A·B 12:30 1x2 €100 § 14"];

  for (const name of ["Inter_400Regular.ttf", "Inter_600SemiBold.ttf"]) {
    it(`${name} lays out text exactly like the full font, and every drawn glyph has a code point`, () => {
      const full = fontkit.create(readFileSync(new URL(`../../../tools/fonts/source/${name}`, import.meta.url)));
      const trimmed = fontkit.create(readFileSync(new URL(`../assets/${name}`, import.meta.url)));
      for (const text of samples) {
        const a = full.layout(text);
        const b = trimmed.layout(text);
        expect(b.glyphs.length).toBe(a.glyphs.length);
        b.glyphs.forEach((g, i) => {
          expect(g.advanceWidth).toBe(a.glyphs[i]!.advanceWidth);
          expect(b.positions[i]!.xAdvance).toBe(a.positions[i]!.xAdvance);
          // pdf-lib only writes widths for glyphs with a code point; a glyph without one would get a default width.
          if (a.glyphs[i]!.codePoints.length) expect(g.codePoints.length).toBeGreaterThan(0);
        });
      }
    });
  }
});
