import { describe, expect, it } from "vitest";
import { makeRoom, revealView, revealWritten } from "./keepInView";
import { box } from "./tests/shapes";
import { fitView, toScreen } from "./tools/hand";

const view = { origin: [100, 50], scale: 2 } as const;
const paperOf = (width: number, height: number) => ({ width, height, clear: { top: 0, bottom: height - 100 } });
const before = paperOf(1_000, 800);

const at = (left: number, top: number, side = 20) =>
  box("a", { x: 100 + left / 2, y: 50 + top / 2, w: side, h: side });

describe("a panel that takes room from the paper", () => {
  it("leaves the drawing where it is on screen, beside or below the panel", () => {
    expect(makeRoom(view, [at(300, 300)], before, paperOf(640, 800))).toEqual(view);
    expect(makeRoom(view, [at(300, 300)], before, paperOf(1_000, 700))).toEqual({ origin: [100, 100], scale: 2 });
  });

  it.each([
    ["the right edge", at(700, 300), paperOf(640, 800)],
    ["the top edge", at(300, 40), paperOf(1_000, 700)],
  ])("shows the whole drawing when it would cover ink at %s", (_, shape, after) => {
    const shapes = [shape, at(20, 300)];
    expect(makeRoom(view, shapes, before, after)).toEqual(fitView(shapes, after));
  });

  it("ignores ink that was already outside", () => {
    expect(makeRoom(view, [at(1_200, 300), at(300, -200)], before, paperOf(640, 800))).toEqual(view);
  });
});

describe("showing the shape Hoot points at", () => {
  it("leaves the view alone when the shape is in the clear", () => {
    expect(revealView(view, at(300, 300), before)).toEqual(view);
  });

  it.each([
    ["left", at(-400, 300)],
    ["right", at(1_400, 300)],
    ["top", at(300, -400)],
    ["bottom", at(300, 690)],
  ])("moves by the least distance to a shape beyond the %s", (_, shape) => {
    const revealed = revealView(view, shape, before);
    const [left, top] = toScreen(revealed, [shape.x, shape.y]);
    expect(revealed.scale).toBe(2);
    expect(left).toBeGreaterThanOrEqual(16);
    expect(left + 40).toBeLessThanOrEqual(984);
    expect(top).toBeGreaterThanOrEqual(16);
    expect(top + 40).toBeLessThanOrEqual(684);
  });

  it("zooms out to a shape larger than the paper", () => {
    const large = at(0, 0, 900);
    expect(revealView(view, large, before)).toEqual(fitView([large], before));
  });
});

describe("a text that was just written (W-15)", () => {
  it("leaves the view alone when the whole width shows, even at the very edge or under the strip", () => {
    expect(revealWritten(view, at(955, 300), before)).toBe(view);
    expect(revealWritten(view, at(300, 760), before)).toBe(view);
  });

  it.each([["left", at(-10, 300)], ["right", at(970, 300)]])("shows all of it when it runs off the %s", (_, shape) => {
    expect(revealWritten(view, shape, before)).toEqual(revealView(view, shape, before));
    expect(revealWritten(view, shape, before)).not.toEqual(view);
  });
});
