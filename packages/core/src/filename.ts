import type { Invoice } from "./model";
import { typeCodeOf } from "./validate";

/** Invoice type as a single word for file names. */
const TYPE_WORD: Record<Invoice["kind"], string> = {
  invoice: "Rechnung",
  partial: "Abschlagsrechnung",
  final: "Schlussrechnung",
  creditOrCancellation: "Gutschrift",
  cumulativePartial: "Anzahlungsrechnung",
};

/** Makes text safe for a Windows file name: no reserved or control characters, spaces as dashes. */
function part(s: string, max: number): string {
  return s
    .replace(/[\\/:*?"<>|\u0000-\u001F]/g, " ")
    .trim()
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .slice(0, max)
    .replace(/[-.]+$/, "");
}

/**
 * File name without extension: type, number and customer, e.g. "Schlussrechnung_2027-0001_Beispiel-Handel-GmbH".
 * The XRechnung and the ZUGFeRD file share it and differ only by extension.
 */
export function invoiceFileName(inv: Invoice): string {
  const type = inv.kind === "creditOrCancellation" && typeCodeOf(inv) === "384" ? "Stornorechnung" : TYPE_WORD[inv.kind];
  return [type, part(inv.number, 40), part(inv.buyer.name, 40)].filter(Boolean).join("_");
}
