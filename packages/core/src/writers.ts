import type { Invoice } from "./model";

export { toXRechnungUbl } from "./ubl";

/** ZUGFeRD 2.x / Factur-X, profile EN16931, UN/CEFACT CII syntax. */
export function toZugferdCii(_inv: Invoice): string {
  throw new Error("Not implemented yet.");
}
