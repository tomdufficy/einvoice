/**
 * Planned: render the human-readable invoice and produce a PDF/A-3b with the CII XML embedded
 * as "factur-x.xml" (AFRelationship /Alternative). It needs embedded fonts, an sRGB output intent and
 * XMP metadata with the Factur-X extension schema (DocumentType=INVOICE, ConformanceLevel=EN 16931).
 * Conformance is proven by veraPDF + Mustang in CI.
 */
export function buildZugferdPdf(_ciiXml: string): Uint8Array {
  throw new Error("Not implemented yet.");
}
