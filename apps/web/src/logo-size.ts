/** Sizes for the logo on the PDF. Kept apart from the DOM code so they can be tested. */

/** The logo box on the PDF, in points (about 26 × 8.5 mm). Same as in packages/pdf/src/index.ts. */
export const BOX = { w: 75, h: 24 };
/** Largest stored logo, in pixels: 300 dpi when it fills the box. */
export const MAX = { w: 313, h: 100 };
/** Below this the logo is likely to print blurry. */
export const MIN_DPI = 150;

/** Size to store the logo at. Photos and drawings are only made smaller; vector images (SVG) are drawn at full size. */
export function targetSize(w: number, h: number, vector: boolean): { w: number; h: number } {
  const s = Math.min(MAX.w / w, MAX.h / h, vector ? Infinity : 1);
  return { w: Math.max(1, Math.round(w * s)), h: Math.max(1, Math.round(h * s)) };
}

/** Print resolution when the logo fills the box on the PDF. */
export const printDpi = (w: number, h: number) => Math.round(72 * Math.max(w / BOX.w, h / BOX.h));
