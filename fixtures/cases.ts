import { sampleInvoice, type Invoice } from "../packages/core/src";

/** Made-up test invoices, one per invoice type. CI turns each into XRechnung and runs the official validator on it. */
const earlier = [
  { number: "2026-0041", issueDate: "2026-10-15" },
  { number: "2026-0042", issueDate: "2026-11-15" },
];

export const cases: Record<string, Invoice> = {
  "rechnung": sampleInvoice,
  "abschlagsrechnung": { ...sampleInvoice, number: "2027-0002", kind: "partial" },
  "schlussrechnung": { ...sampleInvoice, number: "2027-0003", kind: "final", precedingInvoices: earlier },
  "gutschrift": { ...sampleInvoice, number: "2027-0004", kind: "creditOrCancellation", precedingInvoices: [earlier[1]!] },
  "stornorechnung": { ...sampleInvoice, number: "2027-0005", kind: "creditOrCancellation", typeCodeOverride: "384", precedingInvoices: [earlier[1]!] },
  "kumulative-anzahlungsrechnung": { ...sampleInvoice, number: "2027-0006", kind: "cumulativePartial", precedingInvoices: earlier },
};
