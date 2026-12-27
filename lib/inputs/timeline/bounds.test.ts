import { describe, expect, it } from "vitest";
import type { Shape } from "@/lib/inputs/contract";
import { rect } from "./tests/shapes";
import { renderCrop, shapeBounds } from "./index";

const base = { id: "a", color: "ink", width: "medium", t0: 0, t1: 0, carried: false } as const;

const cases: { shape: Shape; bounds: number[] }[] = [
  {
    shape: { ...base, kind: "ink", input: "pen", points: [[5, 9, 0.5, 0], [-2, 4, 0.5, 8], [3, 12, 0.5, 16]] },
    bounds: [-2, 4, 5, 12],
  },
  { shape: { ...base, kind: "arrow", from: [40, 10], to: [5, 30] }, bounds: [5, 10, 40, 30] },
  { shape: rect("a", { kind: "ellipse", x: 1, y: 2, w: 30, h: 40 }), bounds: [1, 2, 31, 42] },
  { shape: { ...base, kind: "text", x: 1, y: 2, w: 30, h: 24, text: "v1", size: 20 }, bounds: [1, 2, 31, 26] },
];

describe("bounds", () => {
  it.each(cases)("encloses $shape.kind", ({ shape, bounds }) => {
    expect(shapeBounds(shape)).toEqual(bounds);
  });

  it("crops a render to every visible shape plus 24 px", () => {
    expect(renderCrop([rect("a"), rect("b", { x: 200, y: -50 })])).toEqual([-24, -74, 324, 124]);
  });

  it("has no crop for an empty board", () => {
    expect(renderCrop([])).toBeNull();
  });
});
