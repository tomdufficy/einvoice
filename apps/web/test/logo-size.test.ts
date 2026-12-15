import { describe, expect, it } from "vitest";
import { printDpi, targetSize } from "../src/logo-size";

describe("logo size", () => {
  it("shrinks large images to fit 313 × 100 px, keeping proportions", () => {
    expect(targetSize(3000, 1000, false)).toEqual({ w: 300, h: 100 });
    expect(targetSize(4000, 800, false)).toEqual({ w: 313, h: 63 });
  });
  it("keeps small images as they are, but draws SVG at full size", () => {
    expect(targetSize(120, 40, false)).toEqual({ w: 120, h: 40 });
    expect(targetSize(120, 40, true)).toEqual({ w: 300, h: 100 });
  });
  it("works out the print resolution in the logo box", () => {
    expect(printDpi(313, 100)).toBe(300);
    expect(printDpi(120, 40)).toBe(120);
  });
});
