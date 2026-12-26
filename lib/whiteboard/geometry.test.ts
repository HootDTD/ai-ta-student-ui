import { describe, expect, it } from "vitest";
import type { Shape } from "@/lib/inputs/contract";
import { boundsOf } from "@/lib/inputs/timeline";
import { constrain, defaultShape, dragShape, drawnBounds, hitsShape, moveShapes, resizeShapes, scaleShapes } from "./geometry";
import type { Position } from "./geometry";
import { box, ink, line, text } from "./tests/shapes";

const boxKinds = ["rect", "ellipse"] as const;
const lineKinds = ["line", "arrow"] as const;

describe("drawing (W-13)", () => {
  it.each(boxKinds)("draws a %s in any direction", (kind) => {
    expect(dragShape(kind, [50, 40], [10, 60])).toEqual({ kind, x: 10, y: 40, w: 40, h: 20 });
  });

  it.each(boxKinds)("constrains a %s to equal sides, away from the start", (kind) => {
    expect(constrain(kind, [0, 0], [30, -50])).toEqual([50, -50]);
    expect(constrain(kind, [10, 10], [-30, 20])).toEqual([-30, 50]);
  });

  it.each(lineKinds)("constrains a %s to steps of 15 degrees and keeps its length", (kind) => {
    const [x, y] = constrain(kind, [10, 10], [110, 35]);
    expect((Math.atan2(y - 10, x - 10) * 180) / Math.PI).toBeCloseTo(15);
    expect(Math.hypot(x - 10, y - 10)).toBeCloseTo(Math.hypot(100, 25));
  });

  it.each([0.25, 1, 4])("places default shapes of a fixed screen size at zoom %d", (zoom) => {
    for (const kind of boxKinds) {
      const { w, h } = { w: 0, h: 0, ...defaultShape(kind, [20, 30], zoom) };
      expect([w * zoom, h * zoom]).toEqual([160, 100]);
    }
    for (const kind of lineKinds) {
      expect(defaultShape(kind, [20, 30], zoom)).toEqual({ kind, from: [20 - 80 / zoom, 30], to: [20 + 80 / zoom, 30] });
    }
  });
});

describe("hit test", () => {
  const cases: { name: string; shape: Shape; hits: Position[]; misses: Position[] }[] = [
    { name: "ink", shape: ink("a", [[0, 0, 0.5, 0], [100, 0, 0.5, 9]]), hits: [[50, 6]], misses: [[50, 7], [107, 0]] },
    { name: "a tap", shape: ink("a", [[0, 0, 0.5, 0]]), hits: [[6, 0]], misses: [[7, 0]] },
    { name: "line", shape: line("a"), hits: [[50, -6]], misses: [[50, -7]] },
    { name: "arrow", shape: line("a", { kind: "arrow" }), hits: [[50, 6], [86, 14]], misses: [[14, 14]] },
    { name: "rect", shape: box("a"), hits: [[0, 30], [50, 66]], misses: [[50, 30], [50, 67]] },
    { name: "ellipse", shape: box("a", { kind: "ellipse" }), hits: [[50, 0], [100, 30]], misses: [[50, 30], [2, 2]] },
    { name: "text", shape: text("a"), hits: [[20, 12], [45, 12]], misses: [[46, 12]] },
  ];

  it.each(cases)("finds $name within 5 units of what is drawn", ({ shape, hits, misses }) => {
    expect(hits.filter((at) => !hitsShape(shape, at, 5))).toEqual([]);
    expect(misses.filter((at) => hitsShape(shape, at, 5))).toEqual([]);
  });
});

describe("moving and resizing", () => {
  it("moves every kind of shape and keeps pressure, time and size", () => {
    expect(moveShapes([ink("a", [[1, 2, 0.3, 7]]), line("b", { kind: "arrow" }), box("c"), text("d")], 10, 20)).toEqual([
      ink("a", [[11, 22, 0.3, 7]]),
      line("b", { kind: "arrow", from: [10, 20], to: [110, 20] }),
      box("c", { x: 10, y: 20 }),
      text("d", { x: 10, y: 20 }),
    ]);
  });

  it.each([
    { corner: "nw", to: [50, 30], bounds: [50, 30, 100, 60] },
    { corner: "ne", to: [200, 30], bounds: [0, 30, 200, 60] },
    { corner: "se", to: [200, 120], bounds: [0, 0, 200, 120] },
    { corner: "sw", to: [50, 120], bounds: [50, 0, 100, 120] },
  ] as const)("drags the $corner corner and holds the opposite one", ({ corner, to, bounds }) => {
    const selection = [box("a", { w: 50, h: 30 }), ink("b", [[60, 40, 0.5, 0], [100, 60, 0.5, 8]])];
    expect(boundsOf(resizeShapes(selection, corner, to))).toEqual(bounds);
  });

  it("stops at 8 units instead of turning inside out", () => {
    expect(boundsOf(resizeShapes([box("a")], "se", [-50, -50]))).toEqual([0, 0, 8, 8]);
  });

  it("lengthens a horizontal line without tilting it", () => {
    expect(resizeShapes([line("a")], "se", [200, 40])).toEqual([line("a", { to: [200, 0] })]);
  });

  it("keeps the proportions of a selection that holds text", () => {
    expect(resizeShapes([text("a")], "se", [80, 30])).toEqual([text("a", { w: 80, h: 48, size: 40 })]);
  });

  it("scales about the centre, down to 8 units", () => {
    expect(scaleShapes([box("a")], 2)).toEqual([box("a", { x: -50, y: -30, w: 200, h: 120 })]);
    const [x0, , x1] = boundsOf(scaleShapes([box("a")], 0.01));
    expect(x1 - x0).toBeCloseTo(8);
  });
});

it("the drawn bounds of an arrow include its head and its line width", () => {
  const [x0, y0, x1, y1] = drawnBounds(line("a", { kind: "arrow", from: [0, 0], to: [100, 0] }));
  expect([x0, x1]).toEqual([-1.75, 101.75]);
  expect(y1).toBeGreaterThan(5);
  expect(y0).toBeCloseTo(-y1);
});
