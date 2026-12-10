import type { Cents } from "./money";
import type { InvoiceKind, VatCategory } from "./codes";

/** Internal invoice model. Field names map 1:1 to EN 16931 business terms (BT/BG in comments). */

export interface Address {
  street?: string;          // BT-35 / BT-50
  city: string;             // BT-37 / BT-52
  postcode: string;         // BT-38 / BT-53
  countryCode: string;      // BT-40 / BT-55 (ISO 3166-1 alpha-2)
}

export interface Party {
  name: string;             // BT-27 / BT-44
  vatId?: string;           // BT-31 / BT-48
  address: Address;         // BG-5 / BG-8
  email?: string;           // BT-34 / BT-49 (electronic address)
  contactName?: string;     // BT-41 / BT-56
  contactPhone?: string;    // BT-42 / BT-57
  contactEmail?: string;    // BT-43 / BT-58
}

export interface PrecedingInvoice {
  number: string;           // BT-25
  issueDate?: string;       // BT-26 (YYYY-MM-DD)
}

export interface InvoiceLine {
  id: string;               // BT-126
  description: string;      // BT-153 item name
  quantity: number;         // BT-129
  unitCode: string;         // BT-130 (UN/ECE Rec 20, e.g. "C62" piece, "HUR" hour, "LS" lump sum)
  unitPrice: Cents;         // BT-146 net price
  vatCategory: VatCategory; // BT-151
  vatRate: number;          // BT-152 (percent)
}

export interface Invoice {
  number: string;                  // BT-1
  issueDate: string;               // BT-2
  kind: InvoiceKind;               // → BT-3
  typeCodeOverride?: string;       // BT-3 when an alternative code is chosen
  currency: "EUR";                 // BT-5
  dueDate?: string;                // BT-9
  buyerReference?: string;         // BT-10 (Leitweg-ID for public clients)
  deliveryDate?: string;           // BT-72
  servicePeriod?: { from: string; to: string }; // BG-14
  seller: Party;                   // BG-4
  buyer: Party;                    // BG-7
  buyerIsPublicSector?: boolean;
  precedingInvoices: PrecedingInvoice[]; // BG-3
  lines: InvoiceLine[];            // BG-25
  vatExemptionReason?: string;     // BT-120
  payment: { iban: string; bic?: string; accountName?: string }; // BG-17
  paidAmount?: Cents;              // BT-113
  notes: string[];                 // BT-22
  /** Totals finance expects (from the Excel sheet), used to cross-check our maths. */
  expectedGrossTotal?: Cents;
}
