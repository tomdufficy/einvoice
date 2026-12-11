import type { Invoice, Party } from "./model";
import { formatCents } from "./money";
import { computeTotals, lineNet } from "./totals";
import { typeCodeOf } from "./validate";
import { el, render, type Node } from "./xml";

/**
 * ZUGFeRD 2.x / Factur-X, profile EN 16931, in UN/CEFACT CII syntax.
 * This is the XML embedded in the ZUGFeRD PDF as factur-x.xml. Element order follows the CII schema.
 */
export const ZUGFERD_EN16931_GUIDELINE = "urn:cen.eu:en16931:2017";

const NS = {
  "xmlns:rsm": "urn:un:unece:uncefact:data:standard:CrossIndustryInvoice:100",
  "xmlns:ram": "urn:un:unece:uncefact:data:standard:ReusableAggregateBusinessInformationEntity:100",
  "xmlns:udt": "urn:un:unece:uncefact:data:standard:UnqualifiedDataType:100",
  "xmlns:qdt": "urn:un:unece:uncefact:data:standard:QualifiedDataType:100",
};

const date102 = (iso: string) => iso.replace(/-/g, "");
const dateTime = (tag: string, iso: string | undefined) =>
  iso ? el(tag, [el("udt:DateTimeString", date102(iso), { format: "102" })]) : undefined;
const money = (cents: number) => formatCents(cents);
const percent = (rate: number) => String(Number(rate.toFixed(2)));

function party(tag: string, p: Party, withContact: boolean): Node {
  return el(tag, [
    el("ram:Name", p.name),
    withContact
      ? el("ram:DefinedTradeContact", [
          el("ram:PersonName", p.contactName),
          p.contactPhone ? el("ram:TelephoneUniversalCommunication", [el("ram:CompleteNumber", p.contactPhone)]) : undefined,
          p.contactEmail ? el("ram:EmailURIUniversalCommunication", [el("ram:URIID", p.contactEmail)]) : undefined,
        ])
      : undefined,
    el("ram:PostalTradeAddress", [
      el("ram:PostcodeCode", p.address.postcode),
      el("ram:LineOne", p.address.street),
      el("ram:CityName", p.address.city),
      el("ram:CountryID", p.address.countryCode),
    ]),
    p.email ? el("ram:URIUniversalCommunication", [el("ram:URIID", p.email, { schemeID: "EM" })]) : undefined,
    p.vatId ? el("ram:SpecifiedTaxRegistration", [el("ram:ID", p.vatId, { schemeID: "VA" })]) : undefined,
  ]);
}

export function toZugferdCii(inv: Invoice): string {
  const t = computeTotals(inv);
  const cur = inv.currency;

  const lines = inv.lines.map((l) =>
    el("ram:IncludedSupplyChainTradeLineItem", [
      el("ram:AssociatedDocumentLineDocument", [el("ram:LineID", l.id)]),
      el("ram:SpecifiedTradeProduct", [el("ram:Name", l.description)]),
      el("ram:SpecifiedLineTradeAgreement", [el("ram:NetPriceProductTradePrice", [el("ram:ChargeAmount", money(l.unitPrice))])]),
      el("ram:SpecifiedLineTradeDelivery", [el("ram:BilledQuantity", String(l.quantity), { unitCode: l.unitCode })]),
      el("ram:SpecifiedLineTradeSettlement", [
        el("ram:ApplicableTradeTax", [
          el("ram:TypeCode", "VAT"),
          el("ram:CategoryCode", l.vatCategory),
          el("ram:RateApplicablePercent", percent(l.vatRate)),
        ]),
        el("ram:SpecifiedTradeSettlementLineMonetarySummation", [el("ram:LineTotalAmount", money(lineNet(l.quantity, l.unitPrice)))]),
      ]),
    ]),
  );

  const doc = el("rsm:CrossIndustryInvoice", [
    el("rsm:ExchangedDocumentContext", [
      el("ram:GuidelineSpecifiedDocumentContextParameter", [el("ram:ID", ZUGFERD_EN16931_GUIDELINE)]),
    ]),
    el("rsm:ExchangedDocument", [
      el("ram:ID", inv.number),
      el("ram:TypeCode", typeCodeOf(inv)),
      dateTime("ram:IssueDateTime", inv.issueDate),
      ...inv.notes.map((n) => el("ram:IncludedNote", [el("ram:Content", n)])),
    ]),
    el("rsm:SupplyChainTradeTransaction", [
      ...lines,
      el("ram:ApplicableHeaderTradeAgreement", [
        el("ram:BuyerReference", inv.buyerReference),
        party("ram:SellerTradeParty", inv.seller, true),
        party("ram:BuyerTradeParty", inv.buyer, false),
      ]),
      el("ram:ApplicableHeaderTradeDelivery", [
        inv.deliveryDate ? el("ram:ActualDeliverySupplyChainEvent", [dateTime("ram:OccurrenceDateTime", inv.deliveryDate)]) : undefined,
      ]),
      el("ram:ApplicableHeaderTradeSettlement", [
        el("ram:InvoiceCurrencyCode", cur),
        el("ram:SpecifiedTradeSettlementPaymentMeans", [
          el("ram:TypeCode", "58"), // SEPA credit transfer
          el("ram:PayeePartyCreditorFinancialAccount", [
            el("ram:IBANID", inv.payment.iban.replace(/\s+/g, "").toUpperCase()),
            el("ram:AccountName", inv.payment.accountName),
          ]),
          inv.payment.bic ? el("ram:PayeeSpecifiedCreditorFinancialInstitution", [el("ram:BICID", inv.payment.bic)]) : undefined,
        ]),
        ...t.breakdown.map((g) =>
          el("ram:ApplicableTradeTax", [
            el("ram:CalculatedAmount", money(g.tax)),
            el("ram:TypeCode", "VAT"),
            g.category === "S" ? undefined : el("ram:ExemptionReason", inv.vatExemptionReason),
            el("ram:BasisAmount", money(g.taxable)),
            el("ram:CategoryCode", g.category),
            el("ram:RateApplicablePercent", percent(g.rate)),
          ]),
        ),
        inv.servicePeriod
          ? el("ram:BillingSpecifiedPeriod", [
              dateTime("ram:StartDateTime", inv.servicePeriod.from),
              dateTime("ram:EndDateTime", inv.servicePeriod.to),
            ])
          : undefined,
        inv.dueDate ? el("ram:SpecifiedTradePaymentTerms", [dateTime("ram:DueDateDateTime", inv.dueDate)]) : undefined,
        el("ram:SpecifiedTradeSettlementHeaderMonetarySummation", [
          el("ram:LineTotalAmount", money(t.lineTotal)),
          el("ram:TaxBasisTotalAmount", money(t.taxExclusive)),
          el("ram:TaxTotalAmount", money(t.tax), { currencyID: cur }),
          el("ram:GrandTotalAmount", money(t.taxInclusive)),
          t.paid ? el("ram:TotalPrepaidAmount", money(t.paid)) : undefined,
          el("ram:DuePayableAmount", money(t.payable)),
        ]),
        ...inv.precedingInvoices.map((p) =>
          el("ram:InvoiceReferencedDocument", [
            el("ram:IssuerAssignedID", p.number),
            p.issueDate ? el("ram:FormattedIssueDateTime", [el("qdt:DateTimeString", date102(p.issueDate), { format: "102" })]) : undefined,
          ]),
        ),
      ]),
    ]),
  ], NS);

  return `<?xml version="1.0" encoding="UTF-8"?>\n${render(doc)}`;
}
