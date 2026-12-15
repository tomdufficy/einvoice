import type { Invoice } from "./model";
import { KINDS, XRECHNUNG_TYPE_CODES } from "./codes";
import { computeTotals } from "./totals";
import { formatCents } from "./money";
import { unprintableText } from "./pdf-charset";

export type Severity = "error" | "warning" | "info";
export type Target = "xrechnung" | "zugferd";

export interface Issue {
  severity: Severity;
  /** Stable rule id, e.g. "REQ-BT-1". Official rule ids (BR-xx) where one exists. */
  rule: string;
  /** EN 16931 field the issue relates to. */
  field?: string;
  message: string;
  /** The same message in German. */
  de?: string;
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
  const err = (rule: string, field: string | undefined, message: string, de: string) =>
    issues.push({ severity: "error", rule, ...(field ? { field } : {}), message, de });
  const warn = (rule: string, field: string | undefined, message: string, de: string) =>
    issues.push({ severity: "warning", rule, ...(field ? { field } : {}), message, de });
  const info = (rule: string, message: string, de: string) => issues.push({ severity: "info", rule, message, de });
  const eurDe = (c: number) => new Intl.NumberFormat("de-DE", { style: "currency", currency: "EUR" }).format(c / 100);

  // Required header fields
  if (!inv.number.trim()) err("BR-02", "BT-1", "Invoice number is missing.", "Die Rechnungsnummer fehlt.");
  if (!isoDate.test(inv.issueDate)) err("BR-03", "BT-2", "Invoice date is missing or not a valid date.", "Das Rechnungsdatum fehlt oder ist kein gültiges Datum.");
  if (!inv.seller.name.trim()) err("BR-06", "BT-27", "Seller name is missing.", "Der Name unseres Unternehmens fehlt.");
  if (!inv.buyer.name.trim()) err("BR-07", "BT-44", "Customer name is missing.", "Der Name des Kunden fehlt.");
  if (!inv.seller.address.countryCode) err("BR-09", "BT-40", "Seller country is missing.", "Das Land unseres Unternehmens fehlt.");
  if (!inv.buyer.address.countryCode) err("BR-11", "BT-55", "Customer country is missing.", "Das Land des Kunden fehlt.");
  if (inv.lines.length === 0) err("BR-16", "BG-25", "The invoice has no lines.", "Die Rechnung hat keine Positionen.");
  if (!inv.seller.vatId) err("BR-CO-26", "BT-31", "Our VAT ID is missing.", "Unsere USt-IdNr. fehlt.");

  // Type code
  const code = typeCodeOf(inv);
  const kind = KINDS[inv.kind];
  if (target === "xrechnung" && !XRECHNUNG_TYPE_CODES.has(code))
    err("BR-DE-17", "BT-3", `Invoice type code ${code} is not allowed in XRechnung.`, `Der Rechnungstyp ${code} ist in XRechnung nicht zulässig.`);

  // References to earlier invoices
  if (kind.expectsPrecedingInvoice && inv.precedingInvoices.length === 0)
    warn("REF-MISSING", "BG-3", `No earlier invoice is referenced. Adding the number and date of the earlier invoice(s) helps the customer match this ${kind.labelEn.toLowerCase()}.`,
      `Keine frühere Rechnung angegeben. Nummer und Datum der früheren Rechnung(en) helfen dem Kunden, diese ${kind.labelDe} zuzuordnen.`);
  if (inv.kind === "cumulativePartial")
    info("CUMULATIVE", "EN 16931 has no own type for cumulative advance invoices, so this is sent as an advance invoice (326) with the deductions as lines.",
      "EN 16931 hat keinen eigenen Typ für kumulative Anzahlungsrechnungen. Sie wird daher als Abschlagsrechnung (326) mit den Abzügen als Positionen übermittelt.");

  // XRechnung-specific (German CIUS)
  if (target === "xrechnung") {
    if (!inv.buyerReference?.trim())
      err("BR-DE-15", "BT-10", "XRechnung needs a buyer reference (Leitweg-ID for public clients, otherwise e.g. order number).",
        "XRechnung braucht eine Käuferreferenz (bei öffentlichen Auftraggebern die Leitweg-ID, sonst z. B. die Bestellnummer).");
    if (!inv.seller.contactName || !inv.seller.contactPhone || !inv.seller.contactEmail)
      err("BR-DE-2", "BG-6", "XRechnung needs a seller contact (name, phone, email).", "XRechnung braucht unsere Kontaktdaten (Name, Telefon, E-Mail).");
    if (!inv.seller.email) err("BR-DE-SELLER-ADDR", "BT-34", "XRechnung needs the seller's electronic address (email).", "XRechnung braucht unsere elektronische Adresse (E-Mail).");
    if (!inv.buyer.email) err("BR-DE-BUYER-ADDR", "BT-49", "XRechnung needs the customer's electronic address (email).", "XRechnung braucht die elektronische Adresse des Kunden (E-Mail).");
    if (!inv.seller.address.city || !inv.seller.address.postcode)
      err("BR-DE-3", "BT-37", "XRechnung needs our postcode and city.", "XRechnung braucht unsere Postleitzahl und unseren Ort.");
    if (!inv.buyer.address.city || !inv.buyer.address.postcode)
      err("BR-DE-8", "BT-52", "XRechnung needs the customer's postcode and city.", "XRechnung braucht Postleitzahl und Ort des Kunden.");
  }
  if (inv.buyerIsPublicSector && !inv.buyerReference?.trim())
    err("LEITWEG-ID", "BT-10", "Public-sector client: the Leitweg-ID is required.", "Öffentlicher Auftraggeber: Die Leitweg-ID ist Pflicht.");

  // The PDF fonts hold Western and Central European characters. Others print as "?" on the PDF; the XML keeps them.
  if (target === "zugferd")
    for (const u of unprintableText(inv)) {
      const list = u.chars.slice(0, 8).join(" ");
      warn("PDF-CHARS", u.field,
        `Some characters can't be shown on the PDF and print as "?": ${list}. The embedded XML keeps them exactly.`,
        `Einige Zeichen können im PDF nicht dargestellt werden und erscheinen als „?“: ${list}. Die eingebettete XML-Datei enthält sie unverändert.`);
    }

  // Delivery date or service period
  if (!inv.deliveryDate && !inv.servicePeriod)
    warn("DELIVERY-DATE", "BT-72", "No delivery date or service period. German VAT law requires one on the invoice.",
      "Kein Leistungsdatum oder Leistungszeitraum. Das Umsatzsteuergesetz verlangt diese Angabe auf der Rechnung.");

  // VAT
  const cats = new Set(inv.lines.map((l) => l.vatCategory));
  if (cats.has("AE")) {
    if (!inv.buyer.vatId) err("BR-AE-02", "BT-48", "Reverse charge needs the customer's VAT ID.", "Reverse Charge braucht die USt-IdNr. des Kunden.");
    if (!inv.seller.vatId) err("BR-AE-02", "BT-31", "Reverse charge needs our VAT ID.", "Reverse Charge braucht unsere USt-IdNr.");
    if (!inv.vatExemptionReason)
      err("BR-AE-10", "BT-120", 'Reverse charge needs an exemption reason, e.g. "Steuerschuldnerschaft des Leistungsempfängers".',
        "Reverse Charge braucht einen Hinweis auf der Rechnung, z. B. „Steuerschuldnerschaft des Leistungsempfängers“.");
  }
  for (const l of inv.lines) {
    if (l.vatCategory === "S" && l.vatRate <= 0)
      err("BR-S-05", "BT-152", `Line ${l.id}: standard-rated VAT needs a rate above 0%.`, `Position ${l.id}: Der Regelsteuersatz muss über 0 % liegen.`);
    if (["AE", "E", "Z", "K", "G", "O"].includes(l.vatCategory) && l.vatRate !== 0)
      err("BR-VAT-RATE", "BT-152", `Line ${l.id}: VAT category ${l.vatCategory} must have a 0% rate.`, `Position ${l.id}: Die Steuerkategorie ${l.vatCategory} muss 0 % haben.`);
    if (!l.description.trim()) err("BR-25", "BT-153", `Line ${l.id}: description is missing.`, `Position ${l.id}: Die Beschreibung fehlt.`);
  }

  // Payment
  if (!ibanIsValid(inv.payment.iban)) err("IBAN", "BT-84", "The IBAN is not valid (checksum failed).", "Die IBAN ist ungültig (Prüfziffer stimmt nicht).");

  // Cross-check against the total finance typed in Excel
  const totals = computeTotals(inv);
  if (totals.payable > 0 && !inv.dueDate)
    err("BR-CO-25", "BT-9", "A due date is needed when an amount is due.", "Ein Fälligkeitsdatum ist nötig, wenn ein Betrag zu zahlen ist.");
  if (inv.expectedGrossTotal !== undefined && inv.expectedGrossTotal !== totals.taxInclusive)
    err("TOTAL-MISMATCH", "BT-112",
      `Calculated total ${formatCents(totals.taxInclusive)} does not match the Excel total ${formatCents(inv.expectedGrossTotal)}.`,
      `Der berechnete Gesamtbetrag ${eurDe(totals.taxInclusive)} stimmt nicht mit dem Gesamtbetrag in Excel (${eurDe(inv.expectedGrossTotal)}) überein.`);
  if (totals.payable < 0 && inv.kind !== "creditOrCancellation")
    warn("NEGATIVE-PAYABLE", "BT-115", "Amount due is negative. Should this be a credit note?", "Der Zahlbetrag ist negativ. Sollte dies eine Gutschrift sein?");

  return issues;
}

export const hasBlockingIssues = (issues: Issue[]) => issues.some((i) => i.severity === "error");
