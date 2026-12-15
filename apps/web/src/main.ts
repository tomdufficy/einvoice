import { computeTotals, formatCents, hasBlockingIssues, KINDS, sampleInvoice, toXRechnungUbl, toZugferdCii, typeCodeOf, validate, type Invoice, type Issue } from "@einvoice/core";
import { readInvoiceXlsx } from "@einvoice/excel";
import { setupInstallButton, setupUpdates } from "./pwa";
import { loadLogo, setupLogoPicker } from "./logo";
import fontRegularUrl from "@einvoice/pdf/assets/Inter_400Regular.ttf?url";
import fontBoldUrl from "@einvoice/pdf/assets/Inter_600SemiBold.ttf?url";
import iccUrl from "@einvoice/pdf/assets/sRGB_IEC61966_2_1.icc?url";

declare const __APP_VERSION__: string;
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

$("version").textContent = __APP_VERSION__;

let current: Invoice | undefined;

function render(inv: Invoice, readIssues: Issue[] = []) {
  current = inv;
  const t = computeTotals(inv);
  const facts: [string, string][] = [
    ["Type", `${KINDS[inv.kind].labelDe} (${typeCodeOf(inv)})`],
    ["Number", inv.number],
    ["Date", inv.issueDate],
    ["Customer", inv.buyer.name],
    ["Net", `${formatCents(t.taxExclusive)} ${inv.currency}`],
    ["VAT", `${formatCents(t.tax)} ${inv.currency}`],
    ["Total due", `${formatCents(t.payable)} ${inv.currency}`],
  ];
  $("facts").replaceChildren(...facts.flatMap(([k, v]) => [el("dt", k), el("dd", v)]));
  $("summary").hidden = false;

  const xr = validate(inv, "xrechnung");
  const zf = validate(inv, "zugferd");
  const all = dedupe([...readIssues, ...zf, ...xr.map((i) => ({ ...i, message: `XRechnung: ${i.message}` }))]);
  $("issues").replaceChildren(...(all.length ? all.map(issueItem) : [el("li", "No issues found.")]));
  $("checks").hidden = false;

  ($("btn-xr") as HTMLButtonElement).disabled = hasBlockingIssues([...readIssues, ...xr]);
  ($("btn-zf") as HTMLButtonElement).disabled = hasBlockingIssues([...readIssues, ...zf]);
  const status = $("status");
  const blocked = hasBlockingIssues([...readIssues, ...zf]);
  status.className = `status ${blocked ? "bad" : "ok"}`;
  status.textContent = blocked ? "Fix the red items before generating." : "All required EN 16931 fields are present.";
}

function dedupe(issues: Issue[]) {
  const seen = new Set<string>();
  return issues.filter((i) => {
    const k = i.rule + (i.field ?? "");
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

function issueItem(i: Issue) {
  const li = el("li", "");
  li.className = i.severity;
  const body = el("div", i.message);
  body.append(el("small", [i.field, i.rule].filter(Boolean).join(" · ")));
  li.append(body);
  return li;
}

function el(tag: string, text: string) {
  const e = document.createElement(tag);
  e.textContent = text;
  return e;
}

$("sample").addEventListener("click", () => render(sampleInvoice));

/** Saves a file through the browser. Created on this computer; nothing is uploaded. */
function download(content: string | Uint8Array, filename: string, type: string) {
  const url = URL.createObjectURL(new Blob([content as BlobPart], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = filename.replace(/[\\/:*?"<>|]/g, "_");
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

$("btn-xr").addEventListener("click", () => {
  if (!current) return;
  download(toXRechnungUbl(current), `XRechnung_${current.number}.xml`, "application/xml");
  $("status").className = "status ok";
  $("status").textContent = `Saved XRechnung_${current.number}.xml`;
});
const bytes = async (url: string) => new Uint8Array(await (await fetch(url)).arrayBuffer());

$("btn-zf").addEventListener("click", async () => {
  if (!current) return;
  const inv = current;
  const status = $("status");
  status.className = "status";
  status.textContent = "Creating PDF…";
  try {
    const { buildZugferdPdf } = await import("@einvoice/pdf");
    const logo = loadLogo();
    const pdf = await buildZugferdPdf(inv, toZugferdCii(inv), {
      fontRegular: await bytes(fontRegularUrl),
      fontBold: await bytes(fontBoldUrl),
      iccProfile: await bytes(iccUrl),
      ...(logo ? { logo } : {}),
    });
    download(pdf, `ZUGFeRD_${inv.number}.pdf`, "application/pdf");
    status.className = "status ok";
    status.textContent = `Saved ZUGFeRD_${inv.number}.pdf`;
  } catch (e) {
    status.className = "status bad";
    status.textContent = `Couldn't create the PDF: ${e instanceof Error ? e.message : String(e)}`;
  }
});

setupLogoPicker();

const drop = $("drop");
const onFile = async (f: File | undefined) => {
  if (!f) return;
  const status = $("status");
  try {
    const { invoice, issues } = readInvoiceXlsx(new Uint8Array(await f.arrayBuffer()));
    render(invoice, issues);
  } catch (e) {
    current = undefined;
    $("summary").hidden = $("checks").hidden = true;
    ($("btn-xr") as HTMLButtonElement).disabled = ($("btn-zf") as HTMLButtonElement).disabled = true;
    status.className = "status bad";
    status.textContent = `Couldn't read ${f.name}: ${e instanceof Error ? e.message : String(e)}`;
  }
};
($("file") as HTMLInputElement).addEventListener("change", (e) => {
  const input = e.target as HTMLInputElement;
  void onFile(input.files?.[0]);
  input.value = "";
});
drop.addEventListener("dragover", (e) => { e.preventDefault(); drop.classList.add("over"); });
drop.addEventListener("dragleave", () => drop.classList.remove("over"));
drop.addEventListener("drop", (e) => { e.preventDefault(); drop.classList.remove("over"); void onFile(e.dataTransfer?.files[0]); });

setupUpdates((apply) => {
  $("update").hidden = false;
  $("reload").onclick = apply;
});
setupInstallButton($("install") as HTMLButtonElement);
