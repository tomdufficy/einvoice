import type { Invoice } from "./model";

/** XRechnung 3.0.x, UBL 2.1 syntax. */
export function toXRechnungUbl(_inv: Invoice): string {
  throw new Error("Not implemented yet.");
}

/** ZUGFeRD 2.x / Factur-X, profile EN16931, UN/CEFACT CII syntax. */
export function toZugferdCii(_inv: Invoice): string {
  throw new Error("Not implemented yet.");
}
