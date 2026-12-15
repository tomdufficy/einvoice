import { strToU8, zipSync } from "fflate";

/**
 * Builds made-up .xlsx files in the layout of finance's invoice workbook (see docs/field-mapping.md).
 * All names, numbers and amounts are invented.
 */
type Value = string | number | { f: string; v: number };
type SheetSpec = { name: string; cells: Record<string, Value>; footer?: string };

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export function buildXlsx(sheets: SheetSpec[]): Uint8Array {
  const strings: string[] = [];
  const sid = (s: string) => (strings.includes(s) ? strings.indexOf(s) : strings.push(s) - 1);
  const sheetXml = (s: SheetSpec) => {
    const byRow = new Map<number, string[]>();
    const refs = Object.keys(s.cells).sort((a, b) => {
      const [, ca, ra] = /^([A-Z]+)(\d+)$/.exec(a)!; const [, cb, rb] = /^([A-Z]+)(\d+)$/.exec(b)!;
      return Number(ra) - Number(rb) || ca!.localeCompare(cb!);
    });
    for (const ref of refs) {
      const v = s.cells[ref]!;
      const row = Number(/\d+$/.exec(ref)![0]);
      const xml = typeof v === "string" ? `<c r="${ref}" t="s"><v>${sid(v)}</v></c>`
        : typeof v === "number" ? `<c r="${ref}"><v>${v}</v></c>`
        : `<c r="${ref}"><f>${esc(v.f)}</f><v>${v.v}</v></c>`;
      (byRow.get(row) ?? byRow.set(row, []).get(row)!).push(xml);
    }
    const rows = [...byRow].map(([r, cs]) => `<row r="${r}">${cs.join("")}</row>`).join("");
    const hf = s.footer ? `<headerFooter><oddFooter>${esc(s.footer)}</oddFooter></headerFooter>` : "";
    return `<?xml version="1.0" encoding="UTF-8"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${rows}</sheetData>${hf}</worksheet>`;
  };
  const files: Record<string, Uint8Array> = {};
  sheets.forEach((s, i) => (files[`xl/worksheets/sheet${i + 1}.xml`] = strToU8(sheetXml(s))));
  const ns = 'xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"';
  files["xl/workbook.xml"] = strToU8(`<?xml version="1.0" encoding="UTF-8"?><workbook ${ns}><sheets>${sheets.map((s, i) => `<sheet name="${esc(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join("")}</sheets></workbook>`);
  files["xl/_rels/workbook.xml.rels"] = strToU8(`<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join("")}<Relationship Id="rIdS" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/sharedStrings" Target="sharedStrings.xml"/></Relationships>`);
  files["xl/sharedStrings.xml"] = strToU8(`<?xml version="1.0" encoding="UTF-8"?><sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">${strings.map((s) => `<si><t xml:space="preserve">${esc(s)}</t></si>`).join("")}</sst>`);
  files["[Content_Types].xml"] = strToU8(`<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>${sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join("")}<Override PartName="/xl/sharedStrings.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sharedStrings+xml"/></Types>`);
  files["_rels/.rels"] = strToU8(`<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`);
  return zipSync(files);
}

const footer = '&L&"Arial,Regular"&9T: +45 11 22 33 44\nwww.muster-planung.example&C&9Seite &P von &N';

/** Seller and customer block, as in finance's file. The E-Mail lines and "Ihre Referenz" are what XRechnung needs on top. */
const head = (number: string, subject: string): Record<string, Value> => ({
  A1: { f: "TODAY()", v: 46402 }, // 15.01.2027
  D1: "Rahmenplanung",
  F1: `Rechnungsnummer:      ${number}`,
  D3: "Adresse",
  A4: "Muster Planung ApS", D4: "Beispiel Stadtentwicklung GmbH ",
  A5: "Eksempelvej 1", D5: "z. Hd.",
  A6: "1000 Kopenhagen", D6: "Musterstraße 1",
  A7: "Dänemark", D7: "12345 Musterstadt",
  A8: "E-Mail: rechnung@muster-planung.example", D8: "E-Mail: eingangsrechnung@beispiel-stadt.example",
  A10: "Ihre Referenz:", D10: "BV-2025-17",
  A11: "Betreff:", D11: "Rahmenplanung ",
  D12: subject,
  A13: "Leistungszeitraum:", D13: "10/2026 - 12/2026",
  A15: "Leistungsposition", F15: "Honorar",
});
const tail = (row: number): Record<string, Value> => ({
  [`A${row}`]: "Die Rechnung unterliegt dem Reverse-Charge-Verfahren.",
  [`A${row + 1}`]: "Umsatzsteuer-Identifikationsnummer (USt.-IdNr.) der Beispiel Stadtentwicklung GmbH: DE123456789",
  [`A${row + 2}`]: "Umsatzsteuer-Identifikationsnummer (USt.-IdNr.) Muster Planung ApS: DK-12345674",
  [`A${row + 3}`]: "IBAN", [`D${row + 3}`]: "DK50 0040 0440 1162 43",
  [`A${row + 4}`]: "SWIFT Address", [`D${row + 4}`]: "MUSTDKKK",
  [`A${row + 5}`]: "Zahlbar innerhalb von", [`D${row + 5}`]: "15 Tagen",
  [`A${row + 7}`]: "Mit freundlichen Grüßen",
  [`A${row + 8}`]: "Max Mustermann, Partner, Architekt",
});

/**
 * Teilrechnung 03: positions to date, minus Teilrechnung 1 and 2, plus 5 % Nebenkosten. Reverse charge.
 * `asFinanceHasIt: true` leaves out what finance's current file does not contain: the two emails, the customer
 * reference and the earlier invoice numbers.
 */
export const teilrechnungXlsx = ({ asFinanceHasIt = false } = {}) => {
  const cells: Record<string, Value> = {
    ...head("27003", "Teilrechnung 03"),
    A16: "1. Grundlagenermittlung", F16: 2000,
    A17: "2. Vorentwurf", F17: 50000,
    A18: "davon:",
    A19: "Studie A", F19: 6000,
    A20: "Studie B", F20: 4000,
    A21: "3. Entwurf", F21: 20000,
    A22: "4. Besprechungen", F22: 10000,
    A24: "Zwischensumme", F24: { f: "SUM(F16,F17,F21,F22,F23)", v: 82000 },
    A25: "abzgl. Zahlungen vorherige Teilrechnungen",
    A26: "Teilrechnung 1 (Nr. 26045 vom 15.11.2026)", F26: 30000,
    A27: "Teilrechnung 2 (Nr. 26071 vom 15.12.2026)", F27: 25000,
    A28: "Zwischensumme", F28: { f: "F24-SUM(F26:F27)", v: 27000 },
    A29: "Nebenkosten", E29: 0.05, F29: { f: "F28*0.05", v: 1350 },
    A30: "Summe", F30: { f: "SUM(F28:F29)", v: 28350 },
    ...tail(35),
  };
  if (asFinanceHasIt) {
    for (const ref of ["A8", "D8", "A10", "D10"]) delete cells[ref];
    cells.A26 = "Teilrechnung 1";
    cells.A27 = "Teilrechnung 2";
  }
  return buildXlsx([
    { name: "Rechnung", footer, cells },
    { name: "Anlage", cells: { A1: "Beispielquartier Musterallee | Musterstadt" } },
  ]);
};
