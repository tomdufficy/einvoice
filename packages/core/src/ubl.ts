import type { Invoice, Party } from "./model";
import { formatCents } from "./money";
import { computeTotals, lineNet } from "./totals";
import { typeCodeOf } from "./validate";

/**
 * XRechnung 3.0 in UBL 2.1 syntax.
 * Type code 381 (credit note) is written as a UBL CreditNote document; all other codes as a UBL Invoice.
 * Element order follows the UBL 2.1 schema.
 */
export const XRECHNUNG_CUSTOMIZATION_ID = "urn:cen.eu:en16931:2017#compliant#urn:xeinkauf.de:kosit:xrechnung_3.0";

const NS = {
  Invoice: "urn:oasis:names:specification:ubl:schema:xsd:Invoice-2",
  CreditNote: "urn:oasis:names:specification:ubl:schema:xsd:CreditNote-2",
  cac: "urn:oasis:names:specification:ubl:schema:xsd:CommonAggregateComponents-2",
  cbc: "urn:oasis:names:specification:ubl:schema:xsd:CommonBasicComponents-2",
};

const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");

/** Builds XML from nested [tag, attrs?, children | text] tuples, skipping undefined entries. */
type Node = [string, Record<string, string>, (Node | undefined)[] | string] | undefined;
const el = (tag: string, content: (Node | undefined)[] | string | number | undefined, attrs: Record<string, string> = {}): Node =>
  content === undefined || content === "" ? undefined : [tag, attrs, typeof content === "number" ? String(content) : content];

function render(node: Node, indent = ""): string {
  if (!node) return "";
  const [tag, attrs, content] = node;
  const a = Object.entries(attrs).map(([k, v]) => ` ${k}="${esc(v)}"`).join("");
  if (typeof content === "string") return `${indent}<${tag}${a}>${esc(content)}</${tag}>\n`;
  const inner = content.map((c) => render(c, indent + "  ")).join("");
  return `${indent}<${tag}${a}>\n${inner}${indent}</${tag}>\n`;
}

const amount = (cents: number, currency: string) => (tag: string) => el(tag, formatCents(cents), { currencyID: currency });
const percent = (rate: number) => String(Number(rate.toFixed(2)));

function party(p: Party, withContact: boolean): Node {
  return el("cac:Party", [
    el("cbc:EndpointID", p.email, { schemeID: "EM" }),
    el("cac:PostalAddress", [
      el("cbc:StreetName", p.address.street),
      el("cbc:CityName", p.address.city),
      el("cbc:PostalZone", p.address.postcode),
      el("cac:Country", [el("cbc:IdentificationCode", p.address.countryCode)]),
    ]),
    p.vatId ? el("cac:PartyTaxScheme", [el("cbc:CompanyID", p.vatId), el("cac:TaxScheme", [el("cbc:ID", "VAT")])]) : undefined,
    el("cac:PartyLegalEntity", [el("cbc:RegistrationName", p.name)]),
    withContact
      ? el("cac:Contact", [el("cbc:Name", p.contactName), el("cbc:Telephone", p.contactPhone), el("cbc:ElectronicMail", p.contactEmail)])
      : undefined,
  ]);
}

export function toXRechnungUbl(inv: Invoice): string {
  const code = typeCodeOf(inv);
  const isCredit = code === "381";
  const root = isCredit ? "CreditNote" : "Invoice";
  const cur = inv.currency;
  const t = computeTotals(inv);

  const lines = inv.lines.map((l) =>
    el(isCredit ? "cac:CreditNoteLine" : "cac:InvoiceLine", [
      el("cbc:ID", l.id),
      el(isCredit ? "cbc:CreditedQuantity" : "cbc:InvoicedQuantity", String(l.quantity), { unitCode: l.unitCode }),
      amount(lineNet(l.quantity, l.unitPrice), cur)("cbc:LineExtensionAmount"),
      el("cac:Item", [
        el("cbc:Name", l.description),
        el("cac:ClassifiedTaxCategory", [
          el("cbc:ID", l.vatCategory),
          el("cbc:Percent", percent(l.vatRate)),
          el("cac:TaxScheme", [el("cbc:ID", "VAT")]),
        ]),
      ]),
      el("cac:Price", [amount(l.unitPrice, cur)("cbc:PriceAmount")]),
    ]),
  );

  const doc = el(`ubl:${root}`, [
    el("cbc:CustomizationID", XRECHNUNG_CUSTOMIZATION_ID),
    el("cbc:ProfileID", "urn:fdc:peppol.eu:2017:poacc:billing:01:1.0"),
    el("cbc:ID", inv.number),
    el("cbc:IssueDate", inv.issueDate),
    isCredit ? undefined : el("cbc:DueDate", inv.dueDate),
    el(isCredit ? "cbc:CreditNoteTypeCode" : "cbc:InvoiceTypeCode", code),
    ...inv.notes.map((n) => el("cbc:Note", n)),
    el("cbc:DocumentCurrencyCode", cur),
    el("cbc:BuyerReference", inv.buyerReference),
    inv.servicePeriod
      ? el("cac:InvoicePeriod", [el("cbc:StartDate", inv.servicePeriod.from), el("cbc:EndDate", inv.servicePeriod.to)])
      : undefined,
    ...inv.precedingInvoices.map((p) =>
      el("cac:BillingReference", [el("cac:InvoiceDocumentReference", [el("cbc:ID", p.number), el("cbc:IssueDate", p.issueDate)])]),
    ),
    el("cac:AccountingSupplierParty", [party(inv.seller, true)]),
    el("cac:AccountingCustomerParty", [party(inv.buyer, false)]),
    inv.deliveryDate ? el("cac:Delivery", [el("cbc:ActualDeliveryDate", inv.deliveryDate)]) : undefined,
    el("cac:PaymentMeans", [
      el("cbc:PaymentMeansCode", "58"), // SEPA credit transfer
      isCredit ? el("cbc:PaymentDueDate", inv.dueDate) : undefined,
      el("cac:PayeeFinancialAccount", [
        el("cbc:ID", inv.payment.iban.replace(/\s+/g, "").toUpperCase()),
        el("cbc:Name", inv.payment.accountName),
        inv.payment.bic ? el("cac:FinancialInstitutionBranch", [el("cbc:ID", inv.payment.bic)]) : undefined,
      ]),
    ]),
    el("cac:TaxTotal", [
      amount(t.tax, cur)("cbc:TaxAmount"),
      ...t.breakdown.map((g) =>
        el("cac:TaxSubtotal", [
          amount(g.taxable, cur)("cbc:TaxableAmount"),
          amount(g.tax, cur)("cbc:TaxAmount"),
          el("cac:TaxCategory", [
            el("cbc:ID", g.category),
            el("cbc:Percent", percent(g.rate)),
            g.category === "S" ? undefined : el("cbc:TaxExemptionReason", inv.vatExemptionReason),
            el("cac:TaxScheme", [el("cbc:ID", "VAT")]),
          ]),
        ]),
      ),
    ]),
    el("cac:LegalMonetaryTotal", [
      amount(t.lineTotal, cur)("cbc:LineExtensionAmount"),
      amount(t.taxExclusive, cur)("cbc:TaxExclusiveAmount"),
      amount(t.taxInclusive, cur)("cbc:TaxInclusiveAmount"),
      t.paid ? amount(t.paid, cur)("cbc:PrepaidAmount") : undefined,
      amount(t.payable, cur)("cbc:PayableAmount"),
    ]),
    ...lines,
  ], { "xmlns:ubl": NS[root], "xmlns:cac": NS.cac, "xmlns:cbc": NS.cbc });

  return `<?xml version="1.0" encoding="UTF-8"?>\n${render(doc)}`;
}
