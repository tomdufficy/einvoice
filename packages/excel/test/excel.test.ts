import { describe, expect, it } from "vitest";
import { computeTotals, hasBlockingIssues, validate } from "@einvoice/core";
import { excelDate, readInvoiceXlsx, readXlsx } from "../src";
import { buildXlsx, teilrechnungXlsx } from "../../../fixtures/finance-xlsx";

describe("xlsx parser", () => {
  it("reads strings, numbers, formulas and the footer", () => {
    const wb = readXlsx(buildXlsx([{ name: "S", footer: "&LT: +49 1&C&9Seite &P", cells: { A1: "Größe & Co", B2: 1.5, C3: { f: "B2*2", v: 3 } } }]));
    const s = wb.sheets[0]!;
    expect(s.at(1, 0)?.value).toBe("Größe & Co");
    expect(s.at(2, 1)?.value).toBe(1.5);
    expect(s.at(3, 2)).toMatchObject({ value: 3, formula: "B2*2" });
    expect(s.headerFooter[0]).toBe("T: +49 1");
  });
  it("rejects files that are not xlsx", () => {
    expect(() => readXlsx(new TextEncoder().encode("not a zip"))).toThrow(/not an \.xlsx/);
  });
});

describe("finance's invoice layout", () => {
  const { invoice: inv, issues } = readInvoiceXlsx(teilrechnungXlsx());

  it("reads header, parties and payment", () => {
    expect(inv).toMatchObject({
      number: "27003",
      issueDate: "2027-01-15",
      dueDate: "2027-01-30",
      kind: "cumulativePartial",
      servicePeriod: { from: "2026-10-01", to: "2026-12-31" },
      buyerReference: "BV-2025-17",
      payment: { iban: "DK5000400440116243", bic: "MUSTDKKK" },
      vatExemptionReason: "Die Rechnung unterliegt dem Reverse-Charge-Verfahren.",
      notes: ["Betreff: Beratungsleistungen – Teilrechnung 03"],
    });
    expect(inv.seller).toMatchObject({
      name: "Muster Planung ApS", vatId: "DK12345674", email: "rechnung@muster-planung.example",
      contactName: "Max Mustermann", contactPhone: "+45 11 22 33 44",
      address: { street: "Eksempelvej 1", postcode: "1000", city: "Eksempelby", countryCode: "DK" },
    });
    expect(inv.buyer).toMatchObject({
      name: "Beispiel Stadtentwicklung GmbH", vatId: "DE123456789", email: "eingangsrechnung@beispiel-stadt.example",
      address: { street: "Musterstraße 1", postcode: "12345", city: "Musterstadt", countryCode: "DE" },
    });
    expect(readInvoiceXlsx(teilrechnungXlsx()).paymentTermDays).toBe(15);
    expect(readInvoiceXlsx(teilrechnungXlsx()).deductions.map((d) => d.number)).toEqual(["26045", "26071"]);
    expect(inv.precedingInvoices).toEqual([
      { number: "26045", issueDate: "2026-11-15" },
      { number: "26071", issueDate: "2026-12-15" },
    ]);
  });

  it("takes positions from the subtotal formula, deducts earlier invoices and adds the surcharge", () => {
    expect(inv.lines.map((l) => [l.description, l.quantity * l.unitPrice])).toEqual([
      ["1. Analyse", 200000],
      ["2. Konzept", 5000000],
      ["3. Ausarbeitung", 2000000],
      ["4. Besprechungen", 1000000],
      ["abzgl. Teilrechnung 1 (Nr. 26045 vom 15.11.2026)", -3000000],
      ["abzgl. Teilrechnung 2 (Nr. 26071 vom 15.12.2026)", -2500000],
      ["Nebenkosten 5 %", 135000],
    ]);
    expect(inv.lines.every((l) => l.vatCategory === "AE" && l.vatRate === 0 && l.unitPrice > 0)).toBe(true);
    expect(computeTotals(inv).payable).toBe(2835000);
    expect(inv.expectedGrossTotal).toBe(2835000);
  });

  it("passes the checks for both formats", () => {
    expect(issues.filter((i) => i.severity !== "info")).toEqual([]);
    expect(hasBlockingIssues(validate(inv, "zugferd"))).toBe(false);
    expect(hasBlockingIssues(validate(inv, "xrechnung"))).toBe(false);
  });

  it("with only what finance's file has today, ZUGFeRD works and XRechnung needs the emails and reference", () => {
    const r = readInvoiceXlsx(teilrechnungXlsx({ asFinanceHasIt: true }));
    expect(r.deductions.map((d) => d.description)).toEqual(["Teilrechnung 1", "Teilrechnung 2"]);
    expect(hasBlockingIssues(validate(r.invoice, "zugferd"))).toBe(false);
    expect(validate(r.invoice, "xrechnung").filter((i) => i.severity === "error").map((i) => i.field).sort())
      .toEqual(["BG-6", "BT-10", "BT-34", "BT-49"]);
  });

  it("lists deduction rows without invoice numbers so they can be filled in", () => {
    const xlsx = buildXlsx([{ name: "Rechnung", cells: {
      F1: "Rechnungsnummer: 1", A15: "Leistungsposition", F15: "Honorar",
      A16: "1. Planung", F16: 100, A17: "Zwischensumme", F17: { f: "SUM(F16)", v: 100 },
      A18: "abzgl. Zahlungen", A19: "Teilrechnung 1", F19: 40, A20: "Summe", F20: 60,
    } }]);
    const r = readInvoiceXlsx(xlsx);
    expect(r.deductions).toEqual([{ description: "Teilrechnung 1" }]);
    expect(validate(r.invoice, "zugferd").find((i) => i.rule === "REF-MISSING")?.severity).toBe("warning");
    expect(computeTotals(r.invoice).lineTotal).toBe(6000);
  });

  it("sends a Storno with negative amounts as a credit note with positive amounts", () => {
    const xlsx = buildXlsx([{ name: "Rechnung", cells: {
      F1: "Rechnungsnummer: 3", A11: "Betreff:", D11: "Stornorechnung zu Nr. 2", A15: "Leistungsposition", F15: "Betrag",
      A16: "Beratung", F16: -1000, A17: "Summe", F17: -1000, A18: "zzgl. 19 % USt.", F18: -190, A19: "Gesamtbetrag", F19: -1190,
    } }]);
    const r = readInvoiceXlsx(xlsx);
    expect(r.invoice.kind).toBe("creditOrCancellation");
    expect(computeTotals(r.invoice).taxInclusive).toBe(119000);
    expect(r.invoice.expectedGrossTotal).toBe(119000);
    expect(r.issues.map((i) => i.rule)).toContain("EXCEL-CREDIT-SIGN");
  });

  it("explains password-protected files and reads 1904 dates and single-day periods", () => {
    expect(() => readInvoiceXlsx(new Uint8Array([0xd0, 0xcf, 0x11, 0xe0, 0, 0, 0, 0]))).toThrow(/password-protected/);
    const r = readInvoiceXlsx(buildXlsx([{ name: "Rechnung", cells: {
      F1: "Rechnungsnummer: 4", A13: "Leistungszeitraum:", D13: "15.03.2026", A15: "Leistungsposition", F15: "Betrag", A16: "Beratung", F16: 10,
    } }]));
    expect(r.invoice.servicePeriod).toEqual({ from: "2026-03-15", to: "2026-03-15" });
    expect(excelDate(45000, true)).toBe("2027-03-16"); // the 1904 system is 1,462 days later
    expect(excelDate(45000)).toBe("2023-03-15");
  });

  it("uses the VAT rate and gross total shown below the net total", () => {
    const xlsx = buildXlsx([{ name: "Rechnung", cells: {
      F1: "Rechnungsnummer: 2", A15: "Leistungsposition", F15: "Betrag",
      A16: "Beratung", F16: 1000, A17: "Summe", F17: 1000,
      A18: "zzgl. 19 % USt.", F18: 190, A19: "Gesamtbetrag", F19: 1190,
    } }]);
    const r = readInvoiceXlsx(xlsx);
    expect(r.invoice.lines[0]).toMatchObject({ vatCategory: "S", vatRate: 19 });
    expect(r.invoice.expectedGrossTotal).toBe(119000);
    expect(computeTotals(r.invoice).taxInclusive).toBe(119000);
    expect(r.issues.map((i) => i.rule)).not.toContain("EXCEL-VAT-RATE");
  });

  it("flags a rate other than 19 % and blocks mixed rates", () => {
    const sheet = (vatRows: Record<string, string | number>) => buildXlsx([{ name: "Rechnung", cells: {
      F1: "Rechnungsnummer: 5", A15: "Leistungsposition", F15: "Betrag", A16: "Beratung", F16: 1000, A17: "Summe", F17: 1000, ...vatRows,
    } }]);
    const seven = readInvoiceXlsx(sheet({ A18: "zzgl. 7 % USt.", F18: 70, A19: "Gesamtbetrag", F19: 1070 }));
    expect(seven.invoice.lines[0]!.vatRate).toBe(7);
    expect(seven.issues.find((i) => i.rule === "EXCEL-VAT-RATE")?.severity).toBe("warning");
    const mixed = readInvoiceXlsx(sheet({ A18: "zzgl. 19 % USt.", F18: 100, A19: "zzgl. 7 % USt.", F19: 30, A20: "Gesamtbetrag", F20: 1130 }));
    expect(mixed.issues.find((i) => i.rule === "EXCEL-VAT-MIXED")?.severity).toBe("error");
  });
});
