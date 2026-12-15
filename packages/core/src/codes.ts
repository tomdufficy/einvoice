/**
 * Invoice kinds used by finance → BT-3 invoice type code (UNTDID 1001).
 * Source of truth: docs/invoice-types.md.
 */
export type InvoiceKind =
  | "invoice"
  | "partial"
  | "final"
  | "creditOrCancellation"
  | "cumulativePartial";

export interface KindInfo {
  labelDe: string;
  labelEn: string;
  defaultTypeCode: string;
  alternativeTypeCodes: readonly string[];
  /** The invoice normally refers to earlier invoice(s) (BG-3). Optional in EN 16931, so a warning only. */
  expectsPrecedingInvoice: boolean;
}

export const KINDS: Record<InvoiceKind, KindInfo> = {
  invoice: { labelDe: "Rechnung", labelEn: "Invoice", defaultTypeCode: "380", alternativeTypeCodes: [], expectsPrecedingInvoice: false },
  partial: { labelDe: "Abschlagsrechnung", labelEn: "Interim invoice", defaultTypeCode: "326", alternativeTypeCodes: ["875"], expectsPrecedingInvoice: false },
  final: { labelDe: "Schlussrechnung", labelEn: "Final invoice", defaultTypeCode: "380", alternativeTypeCodes: ["877"], expectsPrecedingInvoice: true },
  creditOrCancellation: { labelDe: "Gutschrift / Stornorechnung", labelEn: "Credit note / cancellation", defaultTypeCode: "381", alternativeTypeCodes: ["384"], expectsPrecedingInvoice: true },
  cumulativePartial: { labelDe: "Kumulative Anzahlungsrechnung", labelEn: "Cumulative advance invoice", defaultTypeCode: "326", alternativeTypeCodes: ["875"], expectsPrecedingInvoice: true },
};

/** BR-DE-17: type codes allowed in XRechnung. */
export const XRECHNUNG_TYPE_CODES: ReadonlySet<string> = new Set(["326", "380", "384", "389", "381", "875", "876", "877"]);

/** UNCL 5305 VAT category codes used here. */
export type VatCategory = "S" | "Z" | "E" | "AE" | "K" | "G" | "O";
