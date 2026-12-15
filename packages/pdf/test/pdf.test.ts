/// <reference types="node" />
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { sampleInvoice, toZugferdCii, type Invoice } from "@einvoice/core";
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
