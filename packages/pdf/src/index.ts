import fontkit from "@pdf-lib/fontkit";
import {
  AFRelationship, PDFDocument, PDFHexString, PDFName, PDFString, rgb, type PDFFont, type PDFImage, type PDFPage,
} from "pdf-lib";
import { computeTotals, KINDS, lineNet, typeCodeOf, type Invoice } from "@einvoice/core";

/**
 * Builds a ZUGFeRD PDF: a readable invoice (PDF/A-3b) with the CII XML embedded as factur-x.xml.
 * The visible text is drawn from the same invoice data as the XML, so the two always match.
 */
export interface PdfAssets {
  fontRegular: Uint8Array;
  fontBold: Uint8Array;
  /** sRGB ICC profile, used as the PDF/A output intent. */
  iccProfile: Uint8Array;
  /** Optional company logo (PNG or JPEG, sRGB), chosen once per PC. Never stored in the repo. Fills the logo box. */
  logo?: { bytes: Uint8Array; type: "png" | "jpg" };
}

const A4 = { w: 595.28, h: 841.89 };
const M = 56; // page margin
const INK = rgb(0.11, 0.11, 0.12);
const MUTED = rgb(0.43, 0.43, 0.45);
const LINE = rgb(0.85, 0.85, 0.87);

const UNITS: Record<string, string> = { C62: "Stk.", H87: "Stk.", HUR: "Std.", DAY: "Tag", MON: "Monat", LS: "pauschal", KMT: "km", MTK: "m²", MTR: "m" };
const eur = (cents: number) =>
  new Intl.NumberFormat("de-DE", { style: "currency", currency: "EUR" }).format(cents / 100);
const qty = (n: number) => new Intl.NumberFormat("de-DE", { maximumFractionDigits: 4 }).format(n);
const dateDe = (iso: string) => iso.split("-").reverse().join(".");
/** Country name in German for addresses outside Germany ("DK" → "Dänemark"); empty for Germany. */
const country = (code: string) => (code && code !== "DE" ? (new Intl.DisplayNames("de", { type: "region" }).of(code) ?? code) : "");

export async function buildZugferdPdf(inv: Invoice, ciiXml: string, assets: PdfAssets, now = new Date()): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.registerFontkit(fontkit);
  const regular = await doc.embedFont(assets.fontRegular, { subset: false });
  const bold = await doc.embedFont(assets.fontBold, { subset: false });
  const logo = assets.logo
    ? assets.logo.type === "png" ? await doc.embedPng(assets.logo.bytes) : await doc.embedJpg(assets.logo.bytes)
    : undefined;

  const title = `${KINDS[inv.kind].labelDe} ${inv.number}`;
  drawInvoice(doc, inv, regular, bold, logo);

  // Document info (must match the XMP metadata for PDF/A)
  const producer = "E-Invoice (pdf-lib)";
  doc.setTitle(title);
  doc.setAuthor(inv.seller.name);
  doc.setCreator("E-Invoice");
  doc.setProducer(producer);
  doc.setCreationDate(now);
  doc.setModificationDate(now);

  // Embedded XML (ZUGFeRD / Factur-X)
  await doc.attach(new TextEncoder().encode(ciiXml), "factur-x.xml", {
    mimeType: "text/xml",
    description: "Factur-X/ZUGFeRD invoice",
    afRelationship: AFRelationship.Alternative,
    creationDate: now,
    modificationDate: now,
  });

  const context = doc.context;
  const catalog = doc.catalog;

  // Output intent with sRGB profile
  const icc = context.flateStream(assets.iccProfile, { N: 3 });
  const outputIntent = context.obj({
    Type: "OutputIntent",
    S: "GTS_PDFA1",
    OutputConditionIdentifier: PDFString.of("sRGB IEC61966-2.1"),
    Info: PDFString.of("sRGB IEC61966-2.1"),
    DestOutputProfile: context.register(icc),
  });
  catalog.set(PDFName.of("OutputIntents"), context.obj([context.register(outputIntent)]));

  // XMP metadata: PDF/A-3b plus the Factur-X extension schema
  const xmp = context.stream(new TextEncoder().encode(xmpMetadata(title, inv.seller.name, producer, now)), {
    Type: "Metadata",
    Subtype: "XML",
  });
  catalog.set(PDFName.of("Metadata"), context.register(xmp));

  // Associated files array on the catalog (PDF/A-3). pdf-lib creates the file spec on flush.
  await doc.flush();
  const fileSpecRef = findFileSpec(doc);
  if (!fileSpecRef) throw new Error("Embedded factur-x.xml not found");
  catalog.set(PDFName.of("AF"), context.obj([fileSpecRef]));

  // File identifier (required by PDF/A)
  const id = PDFHexString.of(randomHex(16));
  context.trailerInfo.ID = context.obj([id, id]);

  return doc.save({ useObjectStreams: false });
}

function findFileSpec(doc: PDFDocument) {
  for (const [ref, obj] of doc.context.enumerateIndirectObjects()) {
    const dict = obj as unknown as { get?: (n: PDFName) => unknown };
    if (dict.get?.(PDFName.of("Type"))?.toString() === "/Filespec") return ref;
  }
  return undefined;
}

function randomHex(bytes: number) {
  const a = new Uint8Array(bytes);
  crypto.getRandomValues(a);
  return [...a].map((b) => b.toString(16).padStart(2, "0")).join("");
}

const xmlEsc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

function xmpMetadata(title: string, author: string, producer: string, now: Date) {
  const d = now.toISOString().replace(/\.\d{3}Z$/, "Z");
  return `<?xpacket begin="﻿" id="W5M0MpCehiHzreSzNTczkc9d"?>
<x:xmpmeta xmlns:x="adobe:ns:meta/">
<rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">
<rdf:Description rdf:about="" xmlns:pdfaid="http://www.aiim.org/pdfa/ns/id/">
<pdfaid:part>3</pdfaid:part>
<pdfaid:conformance>B</pdfaid:conformance>
</rdf:Description>
<rdf:Description rdf:about="" xmlns:dc="http://purl.org/dc/elements/1.1/">
<dc:format>application/pdf</dc:format>
<dc:title><rdf:Alt><rdf:li xml:lang="x-default">${xmlEsc(title)}</rdf:li></rdf:Alt></dc:title>
<dc:creator><rdf:Seq><rdf:li>${xmlEsc(author)}</rdf:li></rdf:Seq></dc:creator>
</rdf:Description>
<rdf:Description rdf:about="" xmlns:xmp="http://ns.adobe.com/xap/1.0/">
<xmp:CreatorTool>E-Invoice</xmp:CreatorTool>
<xmp:CreateDate>${d}</xmp:CreateDate>
<xmp:ModifyDate>${d}</xmp:ModifyDate>
</rdf:Description>
<rdf:Description rdf:about="" xmlns:pdf="http://ns.adobe.com/pdf/1.3/">
<pdf:Producer>${xmlEsc(producer)}</pdf:Producer>
</rdf:Description>
<rdf:Description rdf:about="" xmlns:fx="urn:factur-x:pdfa:CrossIndustryDocument:invoice:1p0#">
<fx:DocumentType>INVOICE</fx:DocumentType>
<fx:DocumentFileName>factur-x.xml</fx:DocumentFileName>
<fx:Version>1.0</fx:Version>
<fx:ConformanceLevel>EN 16931</fx:ConformanceLevel>
</rdf:Description>
<rdf:Description rdf:about="" xmlns:pdfaExtension="http://www.aiim.org/pdfa/ns/extension/" xmlns:pdfaSchema="http://www.aiim.org/pdfa/ns/schema#" xmlns:pdfaProperty="http://www.aiim.org/pdfa/ns/property#">
<pdfaExtension:schemas>
<rdf:Bag>
<rdf:li rdf:parseType="Resource">
<pdfaSchema:schema>Factur-X PDFA Extension Schema</pdfaSchema:schema>
<pdfaSchema:namespaceURI>urn:factur-x:pdfa:CrossIndustryDocument:invoice:1p0#</pdfaSchema:namespaceURI>
<pdfaSchema:prefix>fx</pdfaSchema:prefix>
<pdfaSchema:property>
<rdf:Seq>
<rdf:li rdf:parseType="Resource"><pdfaProperty:name>DocumentFileName</pdfaProperty:name><pdfaProperty:valueType>Text</pdfaProperty:valueType><pdfaProperty:category>external</pdfaProperty:category><pdfaProperty:description>name of the embedded XML invoice file</pdfaProperty:description></rdf:li>
<rdf:li rdf:parseType="Resource"><pdfaProperty:name>DocumentType</pdfaProperty:name><pdfaProperty:valueType>Text</pdfaProperty:valueType><pdfaProperty:category>external</pdfaProperty:category><pdfaProperty:description>INVOICE</pdfaProperty:description></rdf:li>
<rdf:li rdf:parseType="Resource"><pdfaProperty:name>Version</pdfaProperty:name><pdfaProperty:valueType>Text</pdfaProperty:valueType><pdfaProperty:category>external</pdfaProperty:category><pdfaProperty:description>The actual version of the Factur-X XML schema</pdfaProperty:description></rdf:li>
<rdf:li rdf:parseType="Resource"><pdfaProperty:name>ConformanceLevel</pdfaProperty:name><pdfaProperty:valueType>Text</pdfaProperty:valueType><pdfaProperty:category>external</pdfaProperty:category><pdfaProperty:description>The conformance level of the embedded Factur-X data</pdfaProperty:description></rdf:li>
</rdf:Seq>
</pdfaSchema:property>
</rdf:li>
</rdf:Bag>
</pdfaExtension:schemas>
</rdf:Description>
</rdf:RDF>
</x:xmpmeta>
<?xpacket end="w"?>`;
}

/* ---------- Layout ---------- */

interface Ctx { doc: PDFDocument; page: PDFPage; y: number; regular: PDFFont; bold: PDFFont; inv: Invoice }

/**
 * Text the font can draw. PDF/A forbids drawing glyphs the font lacks, so characters outside the font (emoji, other
 * scripts) become "?", and control characters become spaces.
 */
const charsets = new WeakMap<PDFFont, Set<number>>();
function printable(font: PDFFont, s: string): string {
  let set = charsets.get(font);
  if (!set) charsets.set(font, (set = new Set(font.getCharacterSet())));
  return [...s.replace(/[\u0000-\u001F\u007F-\u009F]/g, " ")].map((ch) => (set!.has(ch.codePointAt(0)!) ? ch : "?")).join("");
}
function text(c: Ctx, s: string, x: number, y: number, size = 9, font = c.regular, color = INK) {
  c.page.drawText(printable(font, s), { x, y, size, font, color });
}
function textRight(c: Ctx, s: string, right: number, y: number, size = 9, font = c.regular, color = INK) {
  const p = printable(font, s);
  text(c, p, right - font.widthOfTextAtSize(p, size), y, size, font, color);
}
function wrap(font: PDFFont, s: string, size: number, width: number): string[] {
  const out: string[] = [];
  for (const para of s.split(/\r?\n/).map((x) => printable(font, x))) {
    let line = "";
    for (const word of para.split(/\s+/)) {
      const next = line ? `${line} ${word}` : word;
      if (font.widthOfTextAtSize(next, size) <= width || !line) line = next;
      else { out.push(line); line = word; }
    }
    out.push(line);
  }
  return out;
}

function footer(c: Ctx) {
  const s = c.inv.seller;
  const parts = [
    s.name,
    [s.address.street, `${s.address.postcode} ${s.address.city}`].filter(Boolean).join(", "),
    s.vatId ? `USt-IdNr. ${s.vatId}` : "",
    `IBAN ${c.inv.payment.iban}`,
    c.inv.payment.bic ? `BIC ${c.inv.payment.bic}` : "",
  ].filter(Boolean);
  c.page.drawLine({ start: { x: M, y: 50 }, end: { x: A4.w - M, y: 50 }, thickness: 0.5, color: LINE });
  const lines = wrap(c.regular, parts.join("  ·  "), 7.5, A4.w - 2 * M);
  lines.forEach((l, i) => text(c, l, M, 38 - i * 10, 7.5, c.regular, MUTED));
}

function newPage(c: Ctx) {
  footer(c);
  c.page = c.doc.addPage([A4.w, A4.h]);
  c.y = A4.h - M;
}

function drawInvoice(doc: PDFDocument, inv: Invoice, regular: PDFFont, bold: PDFFont, logo?: PDFImage) {
  const c: Ctx = { doc, page: doc.addPage([A4.w, A4.h]), y: A4.h - M, regular, bold, inv };
  const right = A4.w - M;
  const t = computeTotals(inv);

  // Logo (top left) and seller (top right)
  if (logo) {
    const s = Math.min(75 / logo.width, 24 / logo.height); // fill the 75 × 24 pt box (same as BOX in apps/web/src/logo-size.ts)
    c.page.drawImage(logo, { x: M, y: c.y - logo.height * s, width: logo.width * s, height: logo.height * s });
  }
  const seller = inv.seller;
  const sellerLines = [seller.name, seller.address.street ?? "", `${seller.address.postcode} ${seller.address.city}`, country(seller.address.countryCode),
    seller.contactPhone ?? "", seller.contactEmail ?? seller.email ?? ""].filter(Boolean);
  sellerLines.forEach((l, i) => textRight(c, l, right, c.y - 8 - i * 11, 8, i === 0 ? bold : regular, i === 0 ? INK : MUTED));
  c.y -= 120;

  // Recipient
  const b = inv.buyer;
  text(c, [seller.name, seller.address.street, `${seller.address.postcode} ${seller.address.city}`, country(seller.address.countryCode)].filter(Boolean).join(" · "), M, c.y + 16, 6.5, regular, MUTED);
  [b.name, b.address.street ?? "", `${b.address.postcode} ${b.address.city}`, country(b.address.countryCode)]
    .filter(Boolean).forEach((l, i) => text(c, l, M, c.y - i * 13, 10));

  // Invoice facts (right column)
  const facts: [string, string][] = [
    ["Rechnungsnummer", inv.number],
    ["Rechnungsdatum", dateDe(inv.issueDate)],
  ];
  if (inv.servicePeriod) facts.push(["Leistungszeitraum", `${dateDe(inv.servicePeriod.from)} – ${dateDe(inv.servicePeriod.to)}`]);
  if (inv.deliveryDate) facts.push(["Leistungsdatum", dateDe(inv.deliveryDate)]);
  if (inv.buyerReference) facts.push(["Ihre Referenz", inv.buyerReference]);
  if (b.vatId) facts.push(["Ihre USt-IdNr.", b.vatId]);
  for (const p of inv.precedingInvoices) facts.push(["Bezug auf Rechnung", `${p.number}${p.issueDate ? ` vom ${dateDe(p.issueDate)}` : ""}`]);
  facts.forEach(([k, v], i) => {
    text(c, k, 330, c.y - i * 13, 8.5, regular, MUTED);
    textRight(c, v, right, c.y - i * 13, 8.5);
  });
  c.y -= Math.max(4, facts.length) * 13 + 36;

  // Title
  text(c, KINDS[inv.kind].labelDe, M, c.y, 20, bold);
  c.y -= 30;

  // Line table. Service invoices (every line a lump sum, as in finance's files) show only the service and its
  // amount; quantity, unit and unit price appear only when a line actually has them.
  const services = inv.lines.every((l) => Math.abs(l.quantity) === 1 && l.unitCode === "LS");
  const cols = { pos: M, desc: M + 28, qty: 360, unit: 368, price: 470, total: right };
  const descWidth = services ? right - 110 - cols.desc : cols.qty - cols.desc - 50;
  const header = () => {
    text(c, "Pos.", cols.pos, c.y, 8, regular, MUTED);
    text(c, services ? "Leistung" : "Beschreibung", cols.desc, c.y, 8, regular, MUTED);
    if (!services) {
      textRight(c, "Menge", cols.qty, c.y, 8, regular, MUTED);
      text(c, "Einheit", cols.unit, c.y, 8, regular, MUTED);
      textRight(c, "Einzelpreis", cols.price, c.y, 8, regular, MUTED);
    }
    textRight(c, "Betrag", cols.total, c.y, 8, regular, MUTED);
    c.y -= 8;
    c.page.drawLine({ start: { x: M, y: c.y }, end: { x: right, y: c.y }, thickness: 0.5, color: LINE });
    c.y -= 14;
  };
  header();
  inv.lines.forEach((l, i) => {
    const desc = wrap(regular, l.description, 9, descWidth);
    const h = desc.length * 12 + 8;
    if (c.y - h < 120) { newPage(c); header(); }
    text(c, String(i + 1), cols.pos, c.y);
    desc.forEach((d, j) => text(c, d, cols.desc, c.y - j * 12));
    if (!services) {
      textRight(c, qty(l.quantity), cols.qty, c.y);
      text(c, UNITS[l.unitCode] ?? l.unitCode, cols.unit, c.y);
      textRight(c, eur(l.unitPrice), cols.price, c.y);
    }
    textRight(c, eur(lineNet(l.quantity, l.unitPrice)), cols.total, c.y);
    c.y -= h;
  });
  c.page.drawLine({ start: { x: M, y: c.y + 4 }, end: { x: right, y: c.y + 4 }, thickness: 0.5, color: LINE });
  c.y -= 12;

  // Totals
  const rows: [string, string, boolean][] = [["Nettobetrag", eur(t.taxExclusive), false]];
  for (const g of t.breakdown) rows.push([g.category === "S" ? `USt. ${qty(g.rate)} % auf ${eur(g.taxable)}` : `USt. 0 % (${g.category})`, eur(g.tax), false]);
  rows.push(["Gesamtbetrag", eur(t.taxInclusive), true]);
  if (t.paid) rows.push(["Bereits gezahlt", `−${eur(t.paid)}`, false], ["Zahlbetrag", eur(t.payable), true]);
  if (c.y - rows.length * 15 - 80 < 70) newPage(c);
  for (const [k, v, strong] of rows) {
    text(c, k, 330, c.y, 9, strong ? bold : regular, strong ? INK : MUTED);
    textRight(c, v, right, c.y, 9, strong ? bold : regular);
    c.y -= 15;
  }
  c.y -= 16;

  // Notes, payment
  const notes = [
    inv.vatExemptionReason ?? "",
    ...inv.notes,
    inv.dueDate ? `Bitte überweisen Sie ${eur(t.payable)} bis zum ${dateDe(inv.dueDate)} auf das Konto IBAN ${inv.payment.iban}${inv.payment.bic ? `, BIC ${inv.payment.bic}` : ""}, Verwendungszweck ${inv.number}.` : "",
    `Diese Rechnung enthält die strukturierten Rechnungsdaten (EN 16931) als eingebettete Datei factur-x.xml.`,
  ].filter(Boolean);
  for (const n of notes) {
    for (const l of wrap(regular, n, 8.5, right - M)) {
      if (c.y < 70) newPage(c);
      text(c, l, M, c.y, 8.5, regular, n.startsWith("Diese Rechnung") ? MUTED : INK);
      c.y -= 12;
    }
    c.y -= 4;
  }
  footer(c);
}
