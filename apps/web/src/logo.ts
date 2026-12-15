/**
 * The company logo for the PDF. Chosen once per PC and kept only in this browser (localStorage).
 * It is never uploaded and never part of the repo.
 *
 * On upload the image is redrawn on a canvas and saved as a clean PNG: sRGB colour (CMYK logos would break
 * PDF/A), at most 625 × 200 px (300 dpi in the PDF's logo box), without hidden metadata.
 */
import { t } from "./i18n";
import { printDpi, targetSize, MIN_DPI } from "./logo-size";

const KEY = "einvoice.logo";
const MAX_UPLOAD = 10_000_000;
const VERSION = 2;

interface Stored { v?: number; type: "png" | "jpg"; data: string }

const toBase64 = (bytes: Uint8Array) => {
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
};
const fromBase64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

function stored(): Stored | undefined {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as Stored) : undefined;
  } catch {
    return undefined;
  }
}

export function loadLogo(): { bytes: Uint8Array; type: "png" | "jpg" } | undefined {
  const s = stored();
  return s ? { type: s.type, bytes: fromBase64(s.data) } : undefined;
}

/** A logo problem, in both languages so the note follows a language switch. */
class LogoError extends Error {
  constructor(readonly en: string, readonly de: string) {
    super(en);
  }
}

const isSvg = (f: Blob & { name?: string }) => f.type === "image/svg+xml" || /\.svg$/i.test(f.name ?? "");
const accepted = (f: File) => ["image/png", "image/jpeg", "image/webp", "image/svg+xml"].includes(f.type) || /\.(png|jpe?g|webp|svg)$/i.test(f.name);

/** Decodes the image. SVG is loaded as an image, so any script in it does not run. */
async function decode(f: Blob & { name?: string }): Promise<{ src: CanvasImageSource; w: number; h: number; vector: boolean }> {
  try {
    if (isSvg(f)) {
      const img = new Image();
      img.src = `data:image/svg+xml;base64,${toBase64(new Uint8Array(await f.arrayBuffer()))}`;
      await img.decode();
      let w = img.naturalWidth;
      let h = img.naturalHeight;
      if (!w || !h) {
        const vb = /viewBox\s*=\s*["']\s*[-\d.]+[\s,]+[-\d.]+[\s,]+([\d.]+)[\s,]+([\d.]+)/i.exec(await f.text());
        [w, h] = vb ? [Number(vb[1]), Number(vb[2])] : [300, 150];
      }
      return { src: img, w, h, vector: true };
    }
    const bmp = await createImageBitmap(f, { imageOrientation: "from-image" });
    return { src: bmp, w: bmp.width, h: bmp.height, vector: false };
  } catch {
    throw new LogoError("Couldn't read this image. Use a PNG, JPEG, WebP or SVG file.", "Das Bild konnte nicht gelesen werden. Bitte eine PNG-, JPEG-, WebP- oder SVG-Datei verwenden.");
  }
}

/** Redraws the image as a clean sRGB PNG at the size the PDF needs. */
async function clean(f: Blob & { name?: string }): Promise<{ png: Uint8Array; w: number; h: number }> {
  const img = await decode(f);
  const size = targetSize(img.w, img.h, img.vector);
  const canvas = document.createElement("canvas");
  canvas.width = size.w;
  canvas.height = size.h;
  const ctx = canvas.getContext("2d", { colorSpace: "srgb" })!;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(img.src, 0, 0, size.w, size.h);
  if (!ctx.getImageData(0, 0, size.w, size.h).data.some((v, i) => i % 4 === 3 && v > 0))
    throw new LogoError("The image is empty.", "Das Bild ist leer.");
  const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/png"));
  if (!blob) throw new LogoError("Couldn't process this image.", "Das Bild konnte nicht verarbeitet werden.");
  return { png: new Uint8Array(await blob.arrayBuffer()), ...size };
}

function save(png: Uint8Array) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ v: VERSION, type: "png", data: toBase64(png) } satisfies Stored));
  } catch {
    throw new LogoError("The browser has no room to keep the logo.", "Der Browser hat keinen Platz, um das Logo zu speichern.");
  }
}

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

/** Sets up the logo buttons. Returns a function that redraws them (after a language change). */
export function setupLogoPicker(): () => void {
  const preview = $<HTMLImageElement>("logo-preview");
  const choose = $<HTMLButtonElement>("logo-choose");
  const remove = $<HTMLButtonElement>("logo-remove");
  const file = $<HTMLInputElement>("logo-file");
  const note = $("logo-note");
  let message: (() => string) | undefined;
  let level = "";

  const say = (lvl: "warn" | "bad" | "", text?: () => string) => {
    level = lvl;
    message = text;
    note.className = `logo-note small ${level}`;
    note.textContent = message?.() ?? "";
  };
  const lowResNote = (w: number, h: number) =>
    printDpi(w, h) < MIN_DPI
      ? () => t(`Small image (${w} × ${h} px). It may print blurry; about 600 px wide or more is best.`,
          `Kleines Bild (${w} × ${h} px). Es kann unscharf gedruckt werden; ideal sind etwa 600 px Breite oder mehr.`)
      : undefined;

  const show = () => {
    const s = stored();
    preview.hidden = remove.hidden = !s;
    choose.textContent = s ? t("Change", "Ändern") : t("Choose logo", "Logo auswählen");
    if (s) preview.src = `data:image/${s.type === "png" ? "png" : "jpeg"};base64,${s.data}`;
    note.textContent = message?.() ?? "";
  };

  choose.addEventListener("click", () => file.click());
  remove.addEventListener("click", () => {
    localStorage.removeItem(KEY);
    say("");
    show();
  });
  file.addEventListener("change", async () => {
    const f = file.files?.[0];
    file.value = "";
    if (!f) return;
    try {
      if (!accepted(f)) throw new LogoError("The logo must be a PNG, JPEG, WebP or SVG file.", "Das Logo muss eine PNG-, JPEG-, WebP- oder SVG-Datei sein.");
      if (f.size > MAX_UPLOAD) throw new LogoError("The logo file must be smaller than 10 MB.", "Die Logodatei muss kleiner als 10 MB sein.");
      const { png, w, h } = await clean(f);
      save(png);
      const low = lowResNote(w, h);
      say(low ? "warn" : "", low);
    } catch (e) {
      const err = e instanceof LogoError ? e : new LogoError(String(e), String(e));
      say("bad", () => t(err.en, err.de));
    }
    show();
  });

  // Logos saved by earlier versions were stored as uploaded. Clean them once, so CMYK images cannot break the PDF.
  const old = stored();
  if (old && old.v !== VERSION) {
    const bytes = fromBase64(old.data);
    void clean(new Blob([bytes as BlobPart], { type: old.type === "png" ? "image/png" : "image/jpeg" }))
      .then(({ png }) => { save(png); show(); })
      .catch(() => undefined);
  }

  show();
  return show;
}
