import { hasBlockingIssues, sampleInvoice, toXRechnungUbl, toZugferdCii, validate, type Invoice, type Issue } from "@einvoice/core";
import { readInvoiceXlsx, type Deduction } from "@einvoice/excel";
import { rememberedSellerEmail, rememberSellerEmail, renderFields } from "./fields";
import { setupInstallButton, setupUpdates } from "./pwa";
import { loadLogo, setupLogoPicker } from "./logo";
import fontRegularUrl from "@einvoice/pdf/assets/Inter_400Regular.ttf?url";
import fontBoldUrl from "@einvoice/pdf/assets/Inter_600SemiBold.ttf?url";
import iccUrl from "@einvoice/pdf/assets/sRGB_IEC61966_2_1.icc?url";

declare const __APP_VERSION__: string;
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

// The app must not run inside another site's frame (clickjacking). GitHub Pages cannot send a frame-ancestors header.
if (window.top !== window.self) {
  document.body.replaceChildren();
  throw new Error("E-Invoice cannot run inside a frame.");
}

$("version").textContent = __APP_VERSION__;

let current: Invoice | undefined;
let readIssues: Issue[] = [];
let refreshFields = () => {};

/** Shows an invoice (from Excel or the sample) with its field list, then runs the checks. */
function load(inv: Invoice, read: { issues?: Issue[]; deductions?: Deduction[]; paymentTermDays?: number } = {}) {
  if (!inv.seller.email) {
    const remembered = rememberedSellerEmail();
    if (remembered) { inv.seller.email = remembered; inv.seller.contactEmail = remembered; }
  }
  current = inv;
  readIssues = read.issues ?? [];
  refreshFields = renderFields($("fields"), {
    inv,
    deductions: read.deductions ?? [],
    ...(read.paymentTermDays !== undefined ? { paymentTermDays: read.paymentTermDays } : {}),
    changed: update,
  });
  $("summary").hidden = false;
  update();
}

/** Re-runs the checks after a change and enables the buttons that have no blocking issue. */
function update() {
  if (!current) return;
  refreshFields();
  const xr = validate(current, "xrechnung");
  const zf = validate(current, "zugferd");
  const all = dedupe([...readIssues, ...zf, ...xr.map((i) => ({ ...i, message: i.message.startsWith("XRechnung") ? i.message : `XRechnung: ${i.message}` }))]);
  $("issues").replaceChildren(...(all.length ? all.map(issueItem) : [el("li", "No issues found.")]));
  $("checks").hidden = false;

  const xrBlocked = hasBlockingIssues([...readIssues, ...xr]);
  const zfBlocked = hasBlockingIssues([...readIssues, ...zf]);
  ($("btn-xr") as HTMLButtonElement).disabled = xrBlocked;
  ($("btn-zf") as HTMLButtonElement).disabled = zfBlocked;
  const status = $("status");
  status.className = `status ${zfBlocked ? "bad" : "ok"}`;
  status.textContent = zfBlocked ? "Fill in or fix the red items before generating."
    : xrBlocked ? "ZUGFeRD is ready. XRechnung needs the red items filled in."
    : "Ready. All required fields are present.";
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

$("sample").addEventListener("click", () => load(structuredClone(sampleInvoice)));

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
  rememberSellerEmail(current.seller.email);
  download(toXRechnungUbl(current), `XRechnung_${current.number}.xml`, "application/xml");
  $("status").className = "status ok";
  $("status").textContent = `Saved XRechnung_${current.number}.xml`;
});
const bytes = async (url: string) => new Uint8Array(await (await fetch(url)).arrayBuffer());

$("btn-zf").addEventListener("click", async () => {
  if (!current) return;
  const inv = current;
  rememberSellerEmail(inv.seller.email);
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
// Keyboard: Enter or Space on the drop zone opens the file picker.
drop.addEventListener("keydown", (e) => {
  if (e.key === "Enter" || e.key === " ") { e.preventDefault(); ($("file") as HTMLInputElement).click(); }
});
const onFile = async (f: File | undefined) => {
  if (!f) return;
  const status = $("status");
  try {
    const { invoice, ...read } = readInvoiceXlsx(new Uint8Array(await f.arrayBuffer()));
    load(invoice, read);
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
