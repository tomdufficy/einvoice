import type { Invoice } from "./model";

/** Synthetic example: made-up German companies, standard 19% VAT. The IBAN is a documented test IBAN. */
export const sampleInvoice: Invoice = {
  number: "2027-0001",
  issueDate: "2027-01-15",
  kind: "invoice",
  currency: "EUR",
  dueDate: "2027-02-14",
  buyerReference: "PO-4711",
  servicePeriod: { from: "2026-12-01", to: "2026-12-31" },
  seller: {
    name: "Muster Beratung GmbH",
    vatId: "DE999999999",
    address: { street: "Beispielweg 1", city: "Berlin", postcode: "10115", countryCode: "DE" },
    email: "rechnung@muster-beratung.example",
    contactName: "Buchhaltung",
    contactPhone: "+49 30 0000000",
    contactEmail: "buchhaltung@muster-beratung.example",
  },
  buyer: {
    name: "Beispiel Handel GmbH",
    vatId: "DE888888888",
    address: { street: "Musterstraße 1", city: "Hamburg", postcode: "20095", countryCode: "DE" },
    email: "eingangsrechnung@beispiel-bau.example",
  },
  precedingInvoices: [],
  lines: [
    { id: "1", description: "Beratungsleistung", quantity: 1, unitCode: "LS", unitPrice: 1_250_000, vatCategory: "S", vatRate: 19 },
    { id: "2", description: "Projektbesprechung", quantity: 6, unitCode: "HUR", unitPrice: 12_000, vatCategory: "S", vatRate: 19 },
  ],
  payment: { iban: "DE89370400440532013000" },
  notes: [],
  expectedGrossTotal: 1_573_180,
};
