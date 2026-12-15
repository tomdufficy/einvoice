import charset from "./pdf-font-chars.json";
import type { Invoice } from "./model";

const ranges = charset.ranges.map(([a, b]) => [parseInt(a!, 16), parseInt(b!, 16)] as const);

/** True if the PDF fonts can show this character. Line breaks and tabs are drawn as spaces. */
export const pdfCanShow = (ch: string) => {
  const c = ch.codePointAt(0)!;
  return c === 0x09 || c === 0x0a || c === 0x0d || ranges.some(([a, b]) => c >= a && c <= b);
};

/** Text on the PDF that holds characters the PDF fonts lack, with the EN 16931 field it belongs to. */
export function unprintableText(inv: Invoice): { field: string; chars: string[] }[] {
  const fields: [string, string | undefined][] = [
    ["BT-1", inv.number], ["BT-10", inv.buyerReference], ["BT-120", inv.vatExemptionReason],
    ["BT-27", inv.seller.name], ["BT-35", inv.seller.address.street], ["BT-37", inv.seller.address.city], ["BT-41", inv.seller.contactName],
    ["BT-44", inv.buyer.name], ["BT-50", inv.buyer.address.street], ["BT-52", inv.buyer.address.city],
    ...inv.lines.map((l): [string, string] => ["BT-153", l.description]),
    ...inv.notes.map((n): [string, string] => ["BT-22", n]),
  ];
  const out = new Map<string, Set<string>>();
  for (const [field, text] of fields)
    for (const ch of text ?? "")
      if (!pdfCanShow(ch)) (out.get(field) ?? out.set(field, new Set()).get(field)!).add(ch);
  return [...out].map(([field, chars]) => ({ field, chars: [...chars] }));
}
