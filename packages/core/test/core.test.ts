import { describe, expect, it } from "vitest";
import { computeTotals, hasBlockingIssues, ibanIsValid, sampleInvoice, toCents, validate, vatOf, type Invoice } from "../src";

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
    expect(validate(inv, "zugferd").map((i) => i.rule)).toContain("REF-REQUIRED");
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
