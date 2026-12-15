/** Minimal XML builder shared by the XRechnung (UBL) and ZUGFeRD (CII) writers. */

/** Characters XML 1.0 does not allow (control characters, lone surrogates). Excel cells can contain them. */
const ILLEGAL = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]|[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g;

export const esc = (s: string) =>
  s.replace(ILLEGAL, "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");

/** Builds XML from nested [tag, attrs?, children | text] tuples, skipping undefined entries. */
export type Node = [string, Record<string, string>, (Node | undefined)[] | string] | undefined;
export const el = (tag: string, content: (Node | undefined)[] | string | number | undefined, attrs: Record<string, string> = {}): Node =>
  content === undefined || content === "" ? undefined : [tag, attrs, typeof content === "number" ? String(content) : content];

export function render(node: Node, indent = ""): string {
  if (!node) return "";
  const [tag, attrs, content] = node;
  const a = Object.entries(attrs).map(([k, v]) => ` ${k}="${esc(v)}"`).join("");
  if (typeof content === "string") return `${indent}<${tag}${a}>${esc(content)}</${tag}>\n`;
  const inner = content.map((c) => render(c, indent + "  ")).join("");
  return `${indent}<${tag}${a}>\n${inner}${indent}</${tag}>\n`;
}

