/**
 * The company logo for the PDF. Chosen once per PC and kept only in this browser (localStorage).
 * It is never uploaded and never part of the repo.
 */
const KEY = "einvoice.logo";
const MAX_BYTES = 500_000;

interface Stored { type: "png" | "jpg"; data: string }

export function loadLogo(): { bytes: Uint8Array; type: "png" | "jpg" } | undefined {
  const raw = localStorage.getItem(KEY);
  if (!raw) return undefined;
  const s = JSON.parse(raw) as Stored;
  return { type: s.type, bytes: Uint8Array.from(atob(s.data), (c) => c.charCodeAt(0)) };
}

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

export function setupLogoPicker(): void {
  const preview = $<HTMLImageElement>("logo-preview");
  const choose = $<HTMLButtonElement>("logo-choose");
  const remove = $<HTMLButtonElement>("logo-remove");
  const file = $<HTMLInputElement>("logo-file");
  const status = $("status");

  const show = () => {
    const raw = localStorage.getItem(KEY);
    const s = raw ? (JSON.parse(raw) as Stored) : undefined;
    preview.hidden = remove.hidden = !s;
    choose.textContent = s ? "Change" : "Choose logo";
    if (s) preview.src = `data:image/${s.type === "png" ? "png" : "jpeg"};base64,${s.data}`;
  };

  choose.addEventListener("click", () => file.click());
  remove.addEventListener("click", () => {
    localStorage.removeItem(KEY);
    show();
  });
  file.addEventListener("change", async () => {
    const f = file.files?.[0];
    file.value = "";
    if (!f) return;
    const type = f.type === "image/png" ? "png" : f.type === "image/jpeg" ? "jpg" : undefined;
    if (!type) { status.className = "status bad"; status.textContent = "The logo must be a PNG or JPEG image."; return; }
    if (f.size > MAX_BYTES) { status.className = "status bad"; status.textContent = "The logo must be smaller than 500 KB."; return; }
    const buf = new Uint8Array(await f.arrayBuffer());
    let bin = "";
    for (const b of buf) bin += String.fromCharCode(b);
    localStorage.setItem(KEY, JSON.stringify({ type, data: btoa(bin) } satisfies Stored));
    show();
  });
  show();
}
