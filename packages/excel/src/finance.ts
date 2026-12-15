import { toCents, type Address, type Invoice, type InvoiceKind, type InvoiceLine, type Issue, type Party, type PrecedingInvoice, type VatCategory } from "@einvoice/core";
import { colIndex, excelDate, type Cell, type Sheet, type Workbook } from "./xlsx";

/**
 * Reads finance's invoice workbook (layout documented in docs/field-mapping.md).
 * Values are found by their German labels, not by fixed cells, so rows can move.
 */
export interface Deduction { description: string; number?: string; issueDate?: string }
/** The invoice, notes on what was read, and the deduction rows (earlier invoices), whose numbers the user can complete. */
export interface ReadResult { invoice: Invoice; issues: Issue[]; deductions: Deduction[]; /** "Zahlbar innerhalb von 15 Tagen" → 15 */ paymentTermDays?: number }

const str = (c: Cell | undefined) => (typeof c?.value === "string" ? c.value.trim() : typeof c?.value === "number" ? String(c.value) : "");
const num = (c: Cell | undefined): number | undefined => {
  if (typeof c?.value === "number") return c.value;
  if (typeof c?.value === "string" && /^-?[\d.]+,\d+$|^-?\d+$/.test(c.value.trim())) return Number(c.value.trim().replace(/\./g, "").replace(",", "."));
  return undefined;
};
const deDate = (s: string) => {
  const m = /(\d{1,2})\.(\d{1,2})\.(\d{4})/.exec(s);
  return m ? `${m[3]}-${m[2]!.padStart(2, "0")}-${m[1]!.padStart(2, "0")}` : undefined;
};
const lastDayOfMonth = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate();
const addDays = (iso: string, days: number) => new Date(Date.parse(iso) + days * 86_400_000).toISOString().slice(0, 10);

const COUNTRIES: Record<string, string> = {
  deutschland: "DE", germany: "DE", dänemark: "DK", danmark: "DK", denmark: "DK", österreich: "AT", austria: "AT",
  schweiz: "CH", niederlande: "NL", schweden: "SE", sverige: "SE", norwegen: "NO", norge: "NO", frankreich: "FR",
  belgien: "BE", luxemburg: "LU", polen: "PL", italien: "IT", spanien: "ES",
};
const EMAIL = /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/;

function rowsOf(sheet: Sheet) {
  const rows = new Map<number, Cell[]>();
  for (const c of sheet.cells) (rows.get(c.row) ?? rows.set(c.row, []).get(c.row)!).push(c);
  return rows;
}

export function readFinanceWorkbook(wb: Workbook): ReadResult {
  const issues: Issue[] = [];
  const issue = (severity: Issue["severity"], rule: string, field: string, message: string, de: string) => issues.push({ severity, rule, field, message, de });
  const deNum = (n: number) => new Intl.NumberFormat("de-DE", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(n);
  const sheet = wb.sheets.find((s) => /^rechnung/i.test(s.name)) ?? wb.sheets[0]!;
  const rows = rowsOf(sheet);
  const find = (re: RegExp) => sheet.cells.find((c) => re.test(str(c)));
  const right = (c: Cell | undefined) => (c ? rows.get(c.row)?.find((x) => x.col > c.col && str(x)) : undefined);
  /** Label cell's own text after the label, or the next value to its right. */
  const labelled = (re: RegExp) => {
    const c = find(re);
    if (!c) return undefined;
    const rest = str(c).replace(re, "").replace(/^[\s:]+/, "").trim();
    return rest || str(right(c)) || undefined;
  };
  const column = (start: Cell) => {
    const out: string[] = [];
    for (let r = start.row; ; r++) {
      const t = str(sheet.at(r, start.col));
      if (!t) break;
      out.push(t);
    }
    return out;
  };

  // Invoice number and date
  const number = labelled(/^Rechnungs-?(?:nummer|nr\.?)/i) ?? "";
  let issueDate = "";
  const dateLabel = labelled(/^(?:Rechnungs)?datum\b/i);
  if (dateLabel) issueDate = deDate(dateLabel) ?? (Number.isFinite(Number(dateLabel)) ? excelDate(Number(dateLabel), wb.date1904) : "");
  if (!issueDate) {
    const today = sheet.cells.find((c) => /^\s*TODAY\(\)\s*$/i.test(c.formula ?? "") && typeof c.value === "number");
    if (today) {
      issueDate = excelDate(today.value as number, wb.date1904);
      issue("info", "EXCEL-DATE", "BT-2",
        `The invoice date comes from the TODAY() formula in cell ${today.ref}: ${issueDate.split("-").reverse().join(".")}, the day the file was last saved in Excel. Check that this is the right date.`,
        `Das Rechnungsdatum stammt aus der Formel HEUTE() in Zelle ${today.ref}: ${issueDate.split("-").reverse().join(".")}, der Tag, an dem die Datei zuletzt in Excel gespeichert wurde. Bitte prüfen, ob das Datum stimmt.`);
    }
  }

  // Address blocks: the customer under "Adresse", our company in column A on the same rows
  const addrLabel = find(/^Adresse$/i);
  const firstRow = addrLabel ? addrLabel.row + 1 : 1;
  const buyerStart = addrLabel ? sheet.at(firstRow, addrLabel.col) : undefined;
  const buyerLines = buyerStart ? column(buyerStart) : [];
  const sellerStart = sheet.cells.find((c) => c.col === 0 && c.row >= firstRow && typeof c.value === "string");
  const sellerLines = sellerStart ? column(sellerStart) : [];
  const seller = party(sellerLines);
  const buyer = party(buyerLines);

  // VAT IDs: "Umsatzsteuer-Identifikationsnummer (USt.-IdNr.) <name>: DE123456789"
  for (const c of sheet.cells) {
    const t = str(c);
    if (!/Umsatzsteuer-Identifikationsnummer|USt\.?-?Id/i.test(t)) continue;
    const m = /([A-Z]{2})[\s-]?([0-9A-Z]{8,12})\s*$/.exec(t) ?? /([A-Z]{2})[\s-]?([0-9A-Z]{8,12})\s*$/.exec(str(right(c)));
    if (!m) continue;
    const id = m[1]! + m[2]!;
    const mentions = (p: Party) => p.name && t.toLowerCase().includes(p.name.toLowerCase());
    const target = mentions(buyer) ? buyer : mentions(seller) ? seller : m[1] === seller.address.countryCode && !seller.vatId ? seller : buyer;
    target.vatId = id;
  }
  for (const p of [seller, buyer]) if (!p.address.countryCode) p.address.countryCode = p.vatId?.slice(0, 2) ?? "DE";

  // Contact: the signer below "Mit freundlichen Grüßen", phone and email from the page footer
  const greeting = find(/^Mit freundlichen Gr/i);
  const signer = greeting ? str(sheet.at(greeting.row + 1, greeting.col)) : "";
  if (signer) seller.contactName = signer.split(",")[0]!.trim();
  const footer = sheet.headerFooter.join("\n");
  const phone = /\b(?:T|Tel|Telefon)\.?:?\s*(\+?[\d][\d\s/()-]{5,}\d)/i.exec(footer)?.[1]?.trim();
  if (phone) seller.contactPhone = phone;
  const footerEmail = EMAIL.exec(footer)?.[0];
  if (!seller.email && footerEmail) seller.email = footerEmail;
  if (seller.email) seller.contactEmail = seller.email;

  // Subject, kind, period, reference
  const betreff = find(/^Betreff/i);
  // Subject: the value right of "Betreff" and the lines below it, while column A stays empty
  const subject: string[] = [];
  const first = right(betreff);
  if (betreff && first)
    for (let r = first.row; str(sheet.at(r, first.col)) && (r === betreff.row || !str(sheet.at(r, betreff.col))); r++)
      subject.push(str(sheet.at(r, first.col)));
  const allText = sheet.cells.map(str).join("\n");
  const servicePeriod = period(labelled(/^Leistungszeitraum/i));
  const delivery = labelled(/^Leistungsdatum/i);
  const buyerReference = labelled(/^(?:Leitweg-?ID|Ihre Referenz|Ihr Zeichen|Bestellnummer)/i);

  // Lines
  const lines: InvoiceLine[] = [];
  const deductions: Deduction[] = [];
  let net: number | undefined;
  let vat: { category: VatCategory; rate: number } = { category: "S", rate: 19 };
  let gross: number | undefined;
  const header = find(/^(?:Leistungsposition|Position|Beschreibung)\b/i);
  const amountHeader = header ? rows.get(header.row)!.find((c) => c.col > header.col && /^(?:Honorar|Betrag|Summe|Gesamt)/i.test(str(c))) : undefined;
  const reverseCharge = sheet.cells.find((c) => /Reverse[- ]Charge|Steuerschuldnerschaft des Leistungsempfängers|§\s*13b/i.test(str(c)));
  if (reverseCharge) vat = { category: "AE", rate: 0 };
  const counts = { positions: 0, deductions: 0, surcharges: 0 };

  if (!header || !amountHeader) {
    issue("error", "EXCEL-LINES", "BG-25", 'Could not find the line table. Its header row needs "Leistungsposition" and "Honorar" (or "Betrag").',
      "Die Positionstabelle wurde nicht gefunden. Ihre Kopfzeile braucht „Leistungsposition“ und „Honorar“ (oder „Betrag“).");
  } else {
    const amountCol = amountHeader.col;
    const labelOf = (row: number) => (rows.get(row) ?? []).find((c) => c.col < amountCol && typeof c.value === "string");
    const amountOf = (row: number) => num(sheet.at(row, amountCol));
    const add = (row: number, quantity: 1 | -1, description: string) => {
      const amount = amountOf(row);
      if (amount === undefined || amount === 0) return;
      const pct = (rows.get(row) ?? []).find((c) => c.col > (labelOf(row)?.col ?? 0) && c.col < amountCol && (num(c) ?? 0) > 0 && (num(c) ?? 0) < 1);
      const label = pct ? `${description} ${String(Number(((num(pct) ?? 0) * 100).toFixed(2))).replace(".", ",")} %` : description;
      const sign = amount < 0 ? -quantity : quantity;
      lines.push({ id: String(lines.length + 1), description: label, quantity: sign, unitCode: "LS", unitPrice: Math.abs(toCents(amount)), vatCategory: vat.category, vatRate: vat.rate });
    };
    const lastRow = Math.max(...rows.keys());
    const isSubtotal = (t: string) => /^Zwischensumme/i.test(t);
    const isTotal = (t: string) => /^(?:Summe|Gesamtsumme|Nettobetrag|Rechnungsbetrag netto)\b/i.test(t);

    // 1. Positions: the cells the first subtotal adds up (so "davon:" breakdowns are not counted twice)
    let r = header.row + 1;
    let firstSubtotal: Cell | undefined;
    for (; r <= lastRow; r++) {
      const t = str(labelOf(r));
      if (isSubtotal(t) || isTotal(t)) { firstSubtotal = sheet.at(r, amountCol); break; }
    }
    const refs = firstSubtotal?.formula ? referencedRows(firstSubtotal.formula, amountCol) : undefined;
    const positionRows = refs ?? (() => {
      const out: number[] = [];
      let inBreakdown = false;
      for (let p = header.row + 1; p < r; p++) {
        const t = str(labelOf(p));
        if (/^davon\b/i.test(t)) inBreakdown = true;
        else if (/^\d+[.)]/.test(t)) inBreakdown = false;
        if (!inBreakdown && amountOf(p) !== undefined) out.push(p);
      }
      return out;
    })();
    for (const p of positionRows) {
      if (p <= header.row || p >= r) continue;
      const before = lines.length;
      add(p, 1, str(labelOf(p)));
      if (lines.length > before) counts.positions++;
    }
    const positionsCheck = firstSubtotal ? num(firstSubtotal) : undefined;
    const sumCents = () => lines.reduce((s, l) => s + l.quantity * l.unitPrice, 0);
    if (positionsCheck !== undefined && toCents(positionsCheck) !== sumCents())
      issue("warning", "EXCEL-SUBTOTAL", "BG-25", `The positions add up to ${(sumCents() / 100).toFixed(2)}, but the Excel subtotal in ${firstSubtotal!.ref} is ${positionsCheck.toFixed(2)}.`,
        `Die Positionen ergeben ${deNum(sumCents() / 100)}, die Zwischensumme in Excel (${firstSubtotal!.ref}) ist ${deNum(positionsCheck)}.`);

    // 2. After the subtotal: deductions of earlier invoices ("abzgl. …"), surcharges, then the total
    let deducting = false;
    if (isTotal(str(labelOf(r)))) net = amountOf(r);
    else for (r = r + 1; r <= lastRow; r++) {
      const t = str(labelOf(r));
      if (!t) continue;
      if (isTotal(t)) { net = amountOf(r); break; }
      if (isSubtotal(t)) { deducting = false; continue; }
      if (/^abzgl\.?|^abzüglich/i.test(t)) { deducting = true; if (amountOf(r) === undefined) continue; }
      if (amountOf(r) === undefined) continue;
      if (deducting) {
        add(r, -1, /^abz/i.test(t) ? t : `abzgl. ${t}`);
        counts.deductions++;
        const n = /(?:Nr\.?|Nummer|Rechnungsnummer)\s*:?\s*([A-Za-z0-9][\w/-]*)/i.exec(t)?.[1];
        const d = deDate(/vom\s+([\d.]+)/i.exec(t)?.[1] ?? "");
        deductions.push({ description: t, ...(n ? { number: n } : {}), ...(d ? { issueDate: d } : {}) });
      } else {
        add(r, 1, t);
        counts.surcharges++;
      }
    }
    // 3. Below the total: VAT and gross total, if the sheet shows them
    const rates = new Set<number>();
    for (let g = r + 1; g <= Math.min(r + 6, lastRow); g++) {
      const t = str(labelOf(g));
      const rate = /(\d+(?:,\d+)?)\s*%\s*(?:USt|MwSt|Umsatzsteuer|Mehrwertsteuer)|(?:USt|MwSt|Umsatzsteuer|Mehrwertsteuer)\D*(\d+(?:,\d+)?)\s*%/i.exec(t);
      if (rate && !reverseCharge) rates.add(Number((rate[1] ?? rate[2])!.replace(",", ".")));
      if (/^(?:Gesamtbetrag|Rechnungsbetrag|Bruttobetrag|Gesamt brutto|Endbetrag)/i.test(t)) gross = amountOf(g);
    }
    // One VAT rate per invoice. 19 % is the normal rate; anything else is flagged.
    const pct = (n: number, de: boolean) => `${de ? String(n).replace(".", ",") : n} %`;
    const found = [...rates];
    if (found.length > 1) {
      issue("error", "EXCEL-VAT-MIXED", "BT-152",
        `The file shows more than one VAT rate (${found.map((n) => pct(n, false)).join(", ")}). The app handles one rate per invoice. Make one invoice per rate.`,
        `Die Datei zeigt mehrere Steuersätze (${found.map((n) => pct(n, true)).join(", ")}). Die App unterstützt einen Steuersatz pro Rechnung. Bitte je Steuersatz eine eigene Rechnung erstellen.`);
    } else if (found.length === 1) {
      vat = { category: "S", rate: found[0]! };
      for (const l of lines) l.vatRate = vat.rate;
      if (vat.rate !== 19)
        issue("warning", "EXCEL-VAT-RATE", "BT-152",
          `The file shows ${pct(vat.rate, false)} VAT instead of the usual 19 %. Check that this rate is right.`,
          `Die Datei zeigt ${pct(vat.rate, true)} USt. statt der üblichen 19 %. Bitte prüfen, ob der Steuersatz stimmt.`);
    }
    if (net !== undefined && toCents(net) !== sumCents())
      issue("warning", "EXCEL-TOTAL", "BT-109", `The lines add up to ${(sumCents() / 100).toFixed(2)}, but the Excel total is ${net.toFixed(2)}.`,
        `Die Positionen ergeben ${deNum(sumCents() / 100)}, die Summe in Excel ist ${deNum(net)}.`);
    issue("info", "EXCEL-READ", "BG-25",
      `Read ${counts.positions} position(s)${counts.deductions ? `, ${counts.deductions} deduction(s) of earlier invoices` : ""}${counts.surcharges ? `, ${counts.surcharges} surcharge(s)` : ""} from sheet "${sheet.name}".`,
      `Aus dem Blatt „${sheet.name}“ gelesen: ${counts.positions} ${counts.positions === 1 ? "Position" : "Positionen"}${counts.deductions ? `, ${counts.deductions} ${counts.deductions === 1 ? "Abzug" : "Abzüge"} früherer Rechnungen` : ""}${counts.surcharges ? `, ${counts.surcharges} ${counts.surcharges === 1 ? "Zuschlag" : "Zuschläge"}` : ""}.`);
  }

  // Kind
  const kindText = [...subject, number].join(" ");
  const kind: InvoiceKind = /schlussrechnung/i.test(kindText) ? "final"
    : /gutschrift|storno/i.test(kindText) ? "creditOrCancellation"
    : /teilrechnung|abschlag|anzahlung/i.test(kindText) ? (counts.deductions ? "cumulativePartial" : "partial")
    : counts.deductions ? "final" : "invoice";

  // A credit note (type 381) states its amounts as positive. If the file shows a Gutschrift/Storno with negative
  // amounts, flip the signs so the customer's system does not read it as a double negative.
  const lineSum = lines.reduce((sum, l) => sum + l.quantity * l.unitPrice, 0);
  if (kind === "creditOrCancellation" && lineSum < 0) {
    for (const l of lines) l.quantity = -l.quantity;
    if (net !== undefined) net = -net;
    if (gross !== undefined) gross = -gross;
    issue("info", "EXCEL-CREDIT-SIGN", "BT-3",
      "The file shows this Gutschrift / Stornorechnung with negative amounts. It is sent as a credit note (type 381), which states the amounts as positive.",
      "Die Datei zeigt diese Gutschrift / Stornorechnung mit negativen Beträgen. Sie wird als Gutschrift (Typ 381) übermittelt, die die Beträge positiv angibt.");
  }

  // Payment
  const iban = labelled(/^IBAN\b/i)?.replace(/\s+/g, "").toUpperCase() ?? "";
  const bic = labelled(/^(?:SWIFT|BIC)\b[\w\s-]*?(?=:|$)/i)?.replace(/\s+/g, "");
  const termDays = /(\d+)\s*Tag/i.exec(labelled(/^Zahlbar innerhalb(?: von)?/i) ?? labelled(/^Zahlungsziel/i) ?? "")?.[1];
  const dueText = labelled(/^(?:Fällig|Zahlbar bis)/i);
  const dueDate = dueText ? deDate(dueText) : termDays && issueDate ? addDays(issueDate, Number(termDays)) : undefined;

  const total = gross ?? (vat.category === "AE" && net !== undefined ? net : undefined);
  const invoice: Invoice = {
    number,
    issueDate,
    kind,
    currency: "EUR",
    seller,
    buyer,
    precedingInvoices: precedingFrom(deductions),
    lines,
    payment: { iban, ...(bic ? { bic } : {}) },
    notes: subject.length ? [`Betreff: ${subject.join(" – ")}`] : [],
    ...(dueDate ? { dueDate } : {}),
    ...(servicePeriod ? { servicePeriod } : {}),
    ...(delivery && deDate(delivery) ? { deliveryDate: deDate(delivery)! } : {}),
    ...(buyerReference ? { buyerReference } : {}),
    ...(reverseCharge ? { vatExemptionReason: str(reverseCharge) } : {}),
    ...(total !== undefined ? { expectedGrossTotal: toCents(total) } : {}),
  };
  if (/Leitweg/i.test(allText) && buyerReference && /^\d{2,12}-/.test(buyerReference)) invoice.buyerIsPublicSector = true;
  return { invoice, issues, deductions, ...(termDays && !dueText ? { paymentTermDays: Number(termDays) } : {}) };
}

/** Deductions with an invoice number → BG-3 references. */
export const precedingFrom = (deductions: Deduction[]): PrecedingInvoice[] =>
  deductions.filter((d) => d.number?.trim()).map((d) => ({ number: d.number!.trim(), ...(d.issueDate ? { issueDate: d.issueDate } : {}) }));

/** Address block lines → party. Recognises "z. Hd.", "E-Mail:", postcode + city and a country line. */
function party(lines: string[]): Party {
  const [name = "", ...rest] = lines;
  const address: Address = { city: "", postcode: "", countryCode: "" };
  const p: Party = { name: name.trim(), address };
  for (const raw of rest) {
    const l = raw.trim();
    const email = EMAIL.exec(l)?.[0];
    if (email && /^E-?Mail/i.test(l)) { p.email = email; continue; }
    if (/^z\.\s*Hd\.?/i.test(l)) { const who = l.replace(/^z\.\s*Hd\.?\s*/i, "").trim(); if (who) p.contactName = who; continue; }
    const pc = /^(?:([A-Z]{1,2})-)?(\d{4,5})\s+(.+)$/.exec(l);
    if (pc && !address.postcode) {
      address.postcode = pc[2]!;
      address.city = pc[3]!.trim();
      if (pc[1]) address.countryCode = pc[1].length === 2 ? pc[1] : pc[1] === "D" ? "DE" : "";
      continue;
    }
    const country = COUNTRIES[l.toLowerCase()];
    if (country) { address.countryCode = country; continue; }
    if (!address.postcode && !address.street) address.street = l;
  }
  return p;
}

/** "04/2025 - 06/2026", "01.04.2025 - 30.06.2026" or "06/2026" → service period. */
function period(s: string | undefined): { from: string; to: string } | undefined {
  if (!s) return undefined;
  const days = [...s.matchAll(/\d{1,2}\.\d{1,2}\.\d{4}/g)].map((m) => deDate(m[0])!);
  if (days.length >= 1) return { from: days[0]!, to: days[days.length - 1]! };
  const months = [...s.matchAll(/(\d{1,2})\s*\/\s*(\d{4})/g)].map((m) => [Number(m[2]), Number(m[1])] as const);
  if (months.length >= 1) {
    const [fy, fm] = months[0]!;
    const [ty, tm] = months[months.length - 1]!;
    const mm = (n: number) => String(n).padStart(2, "0");
    return { from: `${fy}-${mm(fm)}-01`, to: `${ty}-${mm(tm)}-${lastDayOfMonth(ty, tm)}` };
  }
  return undefined;
}

/** Rows referenced in the amount column by a formula such as SUM(F16,F17,F21:F23). */
function referencedRows(formula: string, col: number): number[] | undefined {
  const rows: number[] = [];
  for (const m of formula.matchAll(/\$?([A-Z]+)\$?(\d+)(?::\$?([A-Z]+)\$?(\d+))?/g)) {
    if (colIndex(m[1]!) !== col) continue;
    const a = Number(m[2]);
    const b = m[4] ? Number(m[4]) : a;
    for (let r = Math.min(a, b); r <= Math.max(a, b); r++) rows.push(r);
  }
  return rows.length ? rows : undefined;
}
