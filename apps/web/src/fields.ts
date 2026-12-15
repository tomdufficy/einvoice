import { computeTotals, formatCents, KINDS, lineNet, typeCodeOf, type Invoice } from "@einvoice/core";
import { precedingFrom, type Deduction } from "@einvoice/excel";

/**
 * The field list under "Invoice": every value the e-invoice uses, what the app found, and whether it is missing.
 * Red = required and missing. Orange = recommended and missing. Grey = optional and missing.
 * The emails, reference, date and earlier-invoice numbers can be typed in here.
 */
export interface FieldContext {
  inv: Invoice;
  deductions: Deduction[];
  paymentTermDays?: number;
  /** Called after the user changes a value. */
  changed(): void;
}

type Need = "required" | "xrechnung" | "recommended" | "optional";
const SELLER_EMAIL_KEY = "einvoice.sellerEmail";

export const rememberedSellerEmail = () => localStorage.getItem(SELLER_EMAIL_KEY) ?? undefined;
export const rememberSellerEmail = (email: string | undefined) => {
  if (email?.trim()) localStorage.setItem(SELLER_EMAIL_KEY, email.trim());
};

const h = <K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
};
const deDate = (iso: string | undefined) => (iso ? iso.split("-").reverse().join(".") : "");
const addDays = (iso: string, days: number) => new Date(Date.parse(iso) + days * 86_400_000).toISOString().slice(0, 10);
const join = (...parts: (string | undefined)[]) => parts.filter((p) => p?.trim()).join(", ");
const address = (a: Invoice["seller"]["address"]) => join(a.street, `${a.postcode} ${a.city}`.trim(), a.countryCode);

const MISSING: Record<Need, [string, string]> = {
  required: ["error", "Missing"],
  xrechnung: ["error", "Missing. Needed for XRechnung"],
  recommended: ["warning", "Not found. Recommended"],
  optional: ["none", "Not found"],
};

/** Builds the list into `root` and returns a function that refreshes values and colours. */
export function renderFields(root: HTMLElement, ctx: FieldContext): () => void {
  const updates: (() => void)[] = [];
  root.replaceChildren();
  let section: HTMLElement = root;
  const group = (title: string) => {
    section = h("div", "group");
    section.append(h("h3", undefined, title));
    root.append(section);
  };

  /** A read-only row: shows the value found, or a coloured "missing" note. */
  const row = (label: string, value: () => string, need: Need | (() => Need), complete: () => boolean = () => !!value()) => {
    const r = h("div", "field");
    const v = h("div", "val");
    const note = h("div", "note");
    r.append(h("div", "label", label), v, note);
    section.append(r);
    updates.push(() => {
      const ok = complete();
      const [sev, text] = ok ? ["ok", ""] : MISSING[typeof need === "function" ? need() : need];
      r.dataset.sev = sev;
      v.textContent = value() || "—";
      note.textContent = text;
    });
  };

  /** An editable row: a box filled with what the file had, empty otherwise. */
  const input = (label: string, type: "text" | "email" | "date", get: () => string | undefined, set: (v: string) => void, need: Need) => {
    const r = h("div", "field");
    const box = h("input");
    box.type = type;
    box.value = get() ?? "";
    box.setAttribute("aria-label", label);
    if (type === "email") box.placeholder = "name@company.example";
    const note = h("div", "note");
    box.addEventListener("input", () => { set(box.value.trim()); ctx.changed(); });
    r.append(h("div", "label", label), box, note);
    section.append(r);
    updates.push(() => {
      const ok = !!get()?.trim();
      const [sev, text] = ok ? ["ok", ""] : MISSING[need];
      r.dataset.sev = sev;
      note.textContent = text;
    });
  };

  const { inv } = ctx;
  const kind = KINDS[inv.kind];

  group("Invoice");
  row("Type", () => `${kind.labelDe} (${typeCodeOf(inv)})`, "required");
  row("Number", () => inv.number, "required");
  input("Date", "date", () => inv.issueDate, (v) => {
    inv.issueDate = v;
    if (ctx.paymentTermDays !== undefined) {
      if (v) inv.dueDate = addDays(v, ctx.paymentTermDays); else delete inv.dueDate;
    }
  }, "required");
  row("Due date", () => deDate(inv.dueDate) + (ctx.paymentTermDays !== undefined && inv.dueDate ? ` (${ctx.paymentTermDays} days)` : ""),
    () => (computeTotals(inv).payable > 0 ? "required" : "optional"));
  row("Service period", () => inv.servicePeriod ? `${deDate(inv.servicePeriod.from)} – ${deDate(inv.servicePeriod.to)}` : inv.deliveryDate ? deDate(inv.deliveryDate) : "", "recommended");
  input("Customer reference", "text", () => inv.buyerReference, (v) => { if (v) inv.buyerReference = v; else delete inv.buyerReference; }, "xrechnung");

  if (ctx.deductions.length || kind.expectsPrecedingInvoice) {
    group("Earlier invoices");
    const rows: Deduction[] = ctx.deductions.length ? ctx.deductions
      : inv.precedingInvoices.length ? inv.precedingInvoices.map((p) => ({ description: "Earlier invoice", ...p }))
      : [{ description: "Earlier invoice" }];
    if (!ctx.deductions.length) ctx.deductions = rows;
    for (const d of rows) {
      const r = h("div", "field earlier");
      const num = h("input");
      num.placeholder = "Number";
      num.value = d.number ?? "";
      num.setAttribute("aria-label", `${d.description}: invoice number`);
      const date = h("input");
      date.type = "date";
      date.value = d.issueDate ?? "";
      date.setAttribute("aria-label", `${d.description}: invoice date`);
      const boxes = h("div", "pair");
      boxes.append(num, date);
      const note = h("div", "note");
      const sync = () => {
        if (num.value.trim()) d.number = num.value.trim(); else delete d.number;
        if (date.value) d.issueDate = date.value; else delete d.issueDate;
        inv.precedingInvoices = precedingFrom(ctx.deductions);
        ctx.changed();
      };
      num.addEventListener("input", sync);
      date.addEventListener("input", sync);
      r.append(h("div", "label", d.description), boxes, note);
      section.append(r);
      updates.push(() => {
        const ok = !!d.number && !!d.issueDate;
        r.dataset.sev = ok ? "ok" : "warning";
        note.textContent = ok ? "" : d.number ? "Date not filled in. Recommended" : "Not found. Recommended";
      });
    }
  }

  group("Our company");
  row("Name", () => inv.seller.name, "required");
  row("Address", () => address(inv.seller.address), "required", () => !!(inv.seller.address.postcode && inv.seller.address.city && inv.seller.address.countryCode));
  row("VAT ID", () => inv.seller.vatId ?? "", "required");
  input("Invoice email", "email", () => inv.seller.email, (v) => {
    if (v) { inv.seller.email = v; inv.seller.contactEmail = v; rememberSellerEmail(v); }
    else { delete inv.seller.email; delete inv.seller.contactEmail; }
  }, "xrechnung");
  row("Contact", () => join(inv.seller.contactName, inv.seller.contactPhone), "xrechnung", () => !!(inv.seller.contactName && inv.seller.contactPhone));
  row("IBAN", () => inv.payment.iban, "required");
  row("BIC", () => inv.payment.bic ?? "", "optional");

  group("Customer");
  row("Name", () => inv.buyer.name, "required");
  row("Address", () => address(inv.buyer.address), "required", () => !!(inv.buyer.address.postcode && inv.buyer.address.city && inv.buyer.address.countryCode));
  row("VAT ID", () => inv.buyer.vatId ?? "", () => (inv.lines.some((l) => l.vatCategory === "AE") ? "required" : "optional"));
  input("Invoice email", "email", () => inv.buyer.email, (v) => { if (v) inv.buyer.email = v; else delete inv.buyer.email; }, "xrechnung");

  group("Amounts");
  const amounts = h("div", "amounts");
  section.append(amounts);
  updates.push(() => {
    const t = computeTotals(inv);
    const line = (label: string, cents: number, strong = false) => {
      const r = h("div", strong ? "amount strong" : "amount");
      r.append(h("span", undefined, label), h("span", "num", `${formatCents(cents)} ${inv.currency}`));
      return r;
    };
    const vat = t.breakdown.map((g) => line(g.category === "S" ? `VAT ${g.rate} %` : `VAT 0 % (${g.category === "AE" ? "reverse charge" : g.category})`, g.tax));
    amounts.replaceChildren(
      ...inv.lines.map((l) => line(l.description, lineNet(l.quantity, l.unitPrice))),
      line("Net", t.taxExclusive, true), ...vat, line("Total due", t.payable, true),
    );
  });

  const refresh = () => updates.forEach((u) => u());
  refresh();
  return refresh;
}
