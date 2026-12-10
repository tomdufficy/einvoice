import type { Invoice } from "./model";
import { type Cents, vatOf } from "./money";
import type { VatCategory } from "./codes";

export interface VatBreakdown {
  category: VatCategory;  // BT-118
  rate: number;           // BT-119
  taxable: Cents;         // BT-116
  tax: Cents;             // BT-117
}

export interface Totals {
  lineTotal: Cents;       // BT-106
  taxExclusive: Cents;    // BT-109
  tax: Cents;             // BT-110
  taxInclusive: Cents;    // BT-112
  paid: Cents;            // BT-113
  payable: Cents;         // BT-115
  breakdown: VatBreakdown[]; // BG-23
}

export function lineNet(quantity: number, unitPrice: Cents): Cents {
  return Math.round(quantity * unitPrice);
}

/** Calculates totals per EN 16931: VAT is computed per category/rate group, not per line. */
export function computeTotals(inv: Invoice): Totals {
  const groups = new Map<string, VatBreakdown>();
  let lineTotal = 0;
  for (const l of inv.lines) {
    const net = lineNet(l.quantity, l.unitPrice);
    lineTotal += net;
    const key = `${l.vatCategory}|${l.vatRate}`;
    const g = groups.get(key) ?? { category: l.vatCategory, rate: l.vatRate, taxable: 0, tax: 0 };
    g.taxable += net;
    groups.set(key, g);
  }
  const breakdown = [...groups.values()].map((g) => ({ ...g, tax: vatOf(g.taxable, g.rate) }));
  const tax = breakdown.reduce((s, g) => s + g.tax, 0);
  const paid = inv.paidAmount ?? 0;
  return {
    lineTotal,
    taxExclusive: lineTotal,
    tax,
    taxInclusive: lineTotal + tax,
    paid,
    payable: lineTotal + tax - paid,
    breakdown,
  };
}
