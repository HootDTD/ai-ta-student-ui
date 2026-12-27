import { describe, expect, it } from "vitest";
import { sample, toolBoard } from "../tests/gestures";
import { box } from "../tests/shapes";
import { fitView, hand, lookFrom, nextZoom, toBoard } from "./hand";

const view = { origin: [100, 50], scale: 2 } as const;

it("keeps the point it holds under the pointer", () => {
  const board = toolBoard({ view });
  const held = toBoard(view, [10, 10]);
  const moved = hand({ id: "a", input: "mouse", sample: sample(held, 0) }, board)
    .move([sample(toBoard(view, [70, 30]), 10)], board)
    .preview([]).view;
  expect(moved && toBoard(moved, [70, 30])).toEqual(held);
});

describe("zoom (W-19)", () => {
  it("keeps the point under the fingers while they move and spread", () => {
    const zoomed = lookFrom(view, [40, 60], [90, 20], 1.5);
    expect(zoomed.scale).toBe(3);
    expect(toBoard(zoomed, [90, 20])).toEqual(toBoard(view, [40, 60]));
  });

  it("stays between 25% and 400%", () => {
    expect(lookFrom(view, [0, 0], [0, 0], 100).scale).toBe(4);
    expect(lookFrom(view, [0, 0], [0, 0], 0.01).scale).toBe(0.25);
  });

  it("steps through round percentages", () => {
    expect([nextZoom(1, "in"), nextZoom(1.2, "out"), nextZoom(4, "in"), nextZoom(0.25, "out")]).toEqual([1.5, 1, 4, 0.25]);
  });

  it("fits a large board between the floating controls and never enlarges a small one", () => {
    const paper = { width: 548, height: 424, clear: { top: 52, bottom: 400 } };
    const large = fitView([box("a", { x: 100, y: 100, w: 1_000, h: 300 })], paper);
    expect(large.scale).toBe(0.5);
    expect(toBoard(large, [274, 226])).toEqual([600, 250]);
    expect(fitView([box("a")], paper).scale).toBe(1);
    expect(fitView([], paper)).toEqual({ origin: [-274, -226], scale: 1 });
  });
});
