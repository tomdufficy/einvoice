import { describe, expect, it } from "vitest";
import { printDpi, targetSize } from "../src/logo-size";

describe("logo size", () => {
  it("shrinks large images to fit 625 × 200 px, keeping proportions", () => {
    expect(targetSize(3000, 1000, false)).toEqual({ w: 600, h: 200 });
    expect(targetSize(4000, 800, false)).toEqual({ w: 625, h: 125 });
  });
  it("keeps small images as they are, but draws SVG at full size", () => {
    expect(targetSize(120, 40, false)).toEqual({ w: 120, h: 40 });
    expect(targetSize(120, 40, true)).toEqual({ w: 600, h: 200 });
  });
  it("works out the print resolution in the logo box", () => {
    expect(printDpi(625, 200)).toBe(300);
    expect(printDpi(120, 40)).toBe(60);
  });
});
