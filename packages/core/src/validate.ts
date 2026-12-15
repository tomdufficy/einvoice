import type { Invoice } from "./model";
import { KINDS, XRECHNUNG_TYPE_CODES } from "./codes";
import { computeTotals } from "./totals";
import { formatCents } from "./money";

export type Severity = "error" | "warning" | "info";
export type Target = "xrechnung" | "zugferd";

export interface Issue {
  severity: Severity;
  /** Stable rule id, e.g. "REQ-BT-1". Official rule ids (BR-xx) where one exists. */
  rule: string;
  /** EN 16931 field the issue relates to. */
  field?: string;
  message: string;
}

const isoDate = /^\d{4}-\d{2}-\d{2}$/;

export function typeCodeOf(inv: Invoice): string {
  return inv.typeCodeOverride ?? KINDS[inv.kind].defaultTypeCode;
}

export function ibanIsValid(iban: string): boolean {
  const s = iban.replace(/\s+/g, "").toUpperCase();
  if (!/^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/.test(s)) return false;
  const rearranged = s.slice(4) + s.slice(0, 4);
  let rem = 0;
  for (const ch of rearranged) {
    const v = ch >= "A" ? (ch.charCodeAt(0) - 55).toString() : ch;
    for (const d of v) rem = (rem * 10 + Number(d)) % 97;
  }
  return rem === 1;
}

export function validate(inv: Invoice, target: Target): Issue[] {
  const issues: Issue[] = [];
  const err = (rule: string, field: string | undefined, message: string) =>
    issues.push({ severity: "error", rule, ...(field ? { field } : {}), message });
  const warn = (rule: string, field: string | undefined, message: string) =>
    issues.push({ severity: "warning", rule, ...(field ? { field } : {}), message });
  const info = (rule: string, message: string) => issues.push({ severity: "info", rule, message });

  // Required header fields
  if (!inv.number.trim()) err("BR-02", "BT-1", "Invoice number is missing.");
  if (!isoDate.test(inv.issueDate)) err("BR-03", "BT-2", "Invoice date is missing or not a valid date.");
  if (!inv.seller.name.trim()) err("BR-06", "BT-27", "Seller name is missing.");
  if (!inv.buyer.name.trim()) err("BR-07", "BT-44", "Customer name is missing.");
  if (!inv.seller.address.countryCode) err("BR-09", "BT-40", "Seller country is missing.");
  if (!inv.buyer.address.countryCode) err("BR-11", "BT-55", "Customer country is missing.");
  if (inv.lines.length === 0) err("BR-16", "BG-25", "The invoice has no lines.");
  if (!inv.seller.vatId) err("BR-CO-26", "BT-31", "Our VAT ID is missing.");

  // Type code
  const code = typeCodeOf(inv);
  const kind = KINDS[inv.kind];
  if (target === "xrechnung" && !XRECHNUNG_TYPE_CODES.has(code))
    err("BR-DE-17", "BT-3", `Invoice type code ${code} is not allowed in XRechnung.`);

  // References to earlier invoices
  if (kind.expectsPrecedingInvoice && inv.precedingInvoices.length === 0)
    warn("REF-MISSING", "BG-3", `No earlier invoice is referenced. Adding the number and date of the earlier invoice(s) helps the customer match this ${kind.labelEn.toLowerCase()}.`);
  if (inv.kind === "cumulativePartial")
    info("CUMULATIVE", "EN 16931 has no own type for cumulative advance invoices, so this is sent as an advance invoice (326) with the deductions as lines.");

  // XRechnung-specific (German CIUS)
  if (target === "xrechnung") {
    if (!inv.buyerReference?.trim())
      err("BR-DE-15", "BT-10", "XRechnung needs a buyer reference (Leitweg-ID for public clients, otherwise e.g. order number).");
    if (!inv.seller.contactName || !inv.seller.contactPhone || !inv.seller.contactEmail)
      err("BR-DE-2", "BG-6", "XRechnung needs a seller contact (name, phone, email).");
    if (!inv.seller.email) err("BR-DE-SELLER-ADDR", "BT-34", "XRechnung needs the seller's electronic address (email).");
    if (!inv.buyer.email) err("BR-DE-BUYER-ADDR", "BT-49", "XRechnung needs the customer's electronic address (email).");
    if (!inv.seller.address.city || !inv.seller.address.postcode)
      err("BR-DE-3", "BT-37", "XRechnung needs our postcode and city.");
    if (!inv.buyer.address.city || !inv.buyer.address.postcode)
      err("BR-DE-8", "BT-52", "XRechnung needs the customer's postcode and city.");
  }
  if (inv.buyerIsPublicSector && !inv.buyerReference?.trim())
    err("LEITWEG-ID", "BT-10", "Public-sector client: the Leitweg-ID is required.");

  // Delivery date or service period
  if (!inv.deliveryDate && !inv.servicePeriod)
    warn("DELIVERY-DATE", "BT-72", "No delivery date or service period. German VAT law requires one on the invoice.");

  // VAT
  const cats = new Set(inv.lines.map((l) => l.vatCategory));
  if (cats.has("AE")) {
    if (!inv.buyer.vatId) err("BR-AE-02", "BT-48", "Reverse charge needs the customer's VAT ID.");
    if (!inv.seller.vatId) err("BR-AE-02", "BT-31", "Reverse charge needs our VAT ID.");
    if (!inv.vatExemptionReason)
      err("BR-AE-10", "BT-120", 'Reverse charge needs an exemption reason, e.g. "Steuerschuldnerschaft des Leistungsempfängers".');
  }
  for (const l of inv.lines) {
    if (l.vatCategory === "S" && l.vatRate <= 0)
      err("BR-S-05", "BT-152", `Line ${l.id}: standard-rated VAT needs a rate above 0%.`);
    if (["AE", "E", "Z", "K", "G", "O"].includes(l.vatCategory) && l.vatRate !== 0)
      err("BR-VAT-RATE", "BT-152", `Line ${l.id}: VAT category ${l.vatCategory} must have a 0% rate.`);
    if (!l.description.trim()) err("BR-25", "BT-153", `Line ${l.id}: description is missing.`);
  }

  // Payment
  if (!ibanIsValid(inv.payment.iban)) err("IBAN", "BT-84", "The IBAN is not valid (checksum failed).");

  // Cross-check against the total finance typed in Excel
  const totals = computeTotals(inv);
  if (totals.payable > 0 && !inv.dueDate)
    err("BR-CO-25", "BT-9", "A due date is needed when an amount is due.");
  if (inv.expectedGrossTotal !== undefined && inv.expectedGrossTotal !== totals.taxInclusive)
    err("TOTAL-MISMATCH", "BT-112",
      `Calculated total ${formatCents(totals.taxInclusive)} does not match the Excel total ${formatCents(inv.expectedGrossTotal)}.`);
  if (totals.payable < 0 && inv.kind !== "creditOrCancellation")
    warn("NEGATIVE-PAYABLE", "BT-115", "Amount due is negative. Should this be a credit note?");

  return issues;
}

export const hasBlockingIssues = (issues: Issue[]) => issues.some((i) => i.severity === "error");
