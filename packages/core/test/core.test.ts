import { describe, expect, it } from "vitest";
import { computeTotals, hasBlockingIssues, ibanIsValid, invoiceFileName, sampleInvoice, toCents, toXRechnungUbl, validate, vatOf, type Invoice } from "../src";

describe("money", () => {
  it("parses decimals without float drift", () => {
    expect(toCents("0.1")).toBe(10);
    expect(toCents("1234,56")).toBe(123456);
    expect(toCents(19.995)).toBe(2000);
    expect(toCents("-5.005")).toBe(-501);
  });
  it("rounds VAT half up", () => {
    expect(vatOf(1050, 19)).toBe(200); // 199.5 → 200
  });
});

describe("totals", () => {
  it("sums lines and groups VAT", () => {
    const t = computeTotals(sampleInvoice);
    expect(t.lineTotal).toBe(1_322_000);
    expect(t.tax).toBe(251_180);
    expect(t.taxInclusive).toBe(1_573_180);
    expect(t.breakdown).toHaveLength(1);
  });
});

describe("validate", () => {
  it("accepts the sample for both targets", () => {
    expect(hasBlockingIssues(validate(sampleInvoice, "xrechnung"))).toBe(false);
    expect(hasBlockingIssues(validate(sampleInvoice, "zugferd"))).toBe(false);
  });
  it("checks IBAN checksums", () => {
    expect(ibanIsValid("DE89 3704 0044 0532 0130 00")).toBe(true);
    expect(ibanIsValid("DE89370400440532013001")).toBe(false);
  });
  it("requires a reference on cancellations", () => {
    const inv: Invoice = { ...sampleInvoice, kind: "creditOrCancellation" };
    expect(validate(inv, "zugferd").map((i) => i.rule)).toContain("REF-MISSING");
  });
  it("flags reverse charge without customer VAT ID", () => {
    const { vatId: _drop, ...buyer } = sampleInvoice.buyer;
    const lines = sampleInvoice.lines.map((l) => ({ ...l, vatCategory: "AE" as const, vatRate: 0 }));
    const inv: Invoice = { ...sampleInvoice, buyer, lines, vatExemptionReason: "Steuerschuldnerschaft des Leistungsempfängers" };
    expect(validate(inv, "zugferd").map((i) => i.rule)).toContain("BR-AE-02");
  });
  it("flags a mismatch with the Excel total", () => {
    const inv: Invoice = { ...sampleInvoice, expectedGrossTotal: 1 };
    expect(validate(inv, "zugferd").map((i) => i.rule)).toContain("TOTAL-MISMATCH");
  });
  it("rejects type codes not allowed in XRechnung", () => {
    const inv: Invoice = { ...sampleInvoice, typeCodeOverride: "386" };
    expect(validate(inv, "xrechnung").map((i) => i.rule)).toContain("BR-DE-17");
  });
});

describe("XRechnung writer", () => {
  it("writes an Invoice with the XRechnung 3.0 identifiers and totals", () => {
    const xml = toXRechnungUbl(sampleInvoice);
    expect(xml).toContain("<ubl:Invoice ");
    expect(xml).toContain("urn:xeinkauf.de:kosit:xrechnung_3.0");
    expect(xml).toContain("<cbc:InvoiceTypeCode>380</cbc:InvoiceTypeCode>");
    expect(xml).toContain('<cbc:PayableAmount currencyID="EUR">15731.80</cbc:PayableAmount>');
    expect(xml).toContain('<cbc:TaxAmount currencyID="EUR">2511.80</cbc:TaxAmount>');
  });
  it("writes code 381 as a CreditNote", () => {
    const xml = toXRechnungUbl({ ...sampleInvoice, kind: "creditOrCancellation", precedingInvoices: [{ number: "1", issueDate: "2026-01-01" }] });
    expect(xml).toContain("<ubl:CreditNote ");
    expect(xml).toContain("<cbc:CreditNoteTypeCode>381</cbc:CreditNoteTypeCode>");
    expect(xml).toContain("<cac:CreditNoteLine>");
  });
  it("escapes special characters", () => {
    const xml = toXRechnungUbl({ ...sampleInvoice, buyer: { ...sampleInvoice.buyer, name: "Müller & Söhne <GmbH>" } });
    expect(xml).toContain("Müller &amp; Söhne &lt;GmbH&gt;");
  });
});

describe("file name", () => {
  it("is type, number and customer, safe for Windows", () => {
    const inv = structuredClone(sampleInvoice);
    inv.kind = "final";
    inv.number = "2027/0001";
    inv.buyer.name = 'Beispiel  Handel: "Süd" GmbH.';
    expect(invoiceFileName(inv)).toBe("Schlussrechnung_2027-0001_Beispiel-Handel-Süd-GmbH");
  });
  it("names a cancellation (384) Stornorechnung and shortens long customer names", () => {
    const inv = structuredClone(sampleInvoice);
    inv.kind = "creditOrCancellation";
    inv.typeCodeOverride = "384";
    inv.buyer.name = "A".repeat(80);
    expect(invoiceFileName(inv)).toBe(`Stornorechnung_${inv.number}_${"A".repeat(40)}`);
  });
});

describe("PDF characters", () => {
  it("accepts German, Danish and other European letters", () => {
    const inv = structuredClone(sampleInvoice);
    inv.buyer.name = "Øresund Ærø Åbenrå · Łódź Šťastný Straße ẞ – „Zitat“ € §";
    expect(validate(inv, "zugferd").map((i) => i.rule)).not.toContain("PDF-CHARS");
  });
  it("warns about characters the PDF fonts lack, naming the field", () => {
    const inv = structuredClone(sampleInvoice);
    inv.lines[0]!.description = "Beratung 中文 😀";
    const w = validate(inv, "zugferd").find((i) => i.rule === "PDF-CHARS");
    expect(w).toMatchObject({ severity: "warning", field: "BT-153" });
    expect(w!.message).toContain("中 文 😀");
    expect(validate(inv, "xrechnung").map((i) => i.rule)).not.toContain("PDF-CHARS");
  });
});
