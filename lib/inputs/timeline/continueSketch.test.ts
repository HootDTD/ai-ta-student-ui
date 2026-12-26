import { describe, expect, it } from "vitest";
import type { BoardEvent, Shape } from "@/lib/inputs/contract";
import { add, rect, remove } from "./tests/shapes";
import { continueSketch, lastTime, toWork } from "./index";

const stroke: Shape = {
  id: "stroke", color: "blue", width: "fine", t0: 100, t1: 180, carried: false,
  kind: "ink", input: "pen", points: [[10, 10, 0.5, 100], [17, 25, 0.6, 180]],
};

describe("Continue sketch (C-8)", () => {
  it("starts a log at time 0 with the shapes that were on the board, marked carried", () => {
    const moved = rect("moved", { x: 50, t0: 200, t1: 400 });
    const events: BoardEvent[] = [
      add(180, stroke),
      add(300, rect("moved", { t0: 200, t1: 300 })),
      { t: 400, op: "update", id: "moved", shape: moved },
      add(500, rect("erased")),
      remove(600, "erased", "erase"),
    ];

    expect(continueSketch(events)).toEqual([
      add(0, { ...stroke, t0: 0, t1: 0, carried: true, points: [[10, 10, 0.5, 0], [17, 25, 0.6, 0]] }),
      add(0, { ...moved, t0: 0, t1: 0, carried: true }),
    ]);
  });

  it("lets the new clock start at 0 and tells Hoot which shapes are older", () => {
    const events = continueSketch([add(180, stroke)]);

    expect(lastTime(events, [])).toBe(0);
    expect(toWork(events, [], { data_url: "data:image/png;base64,iVBORw0KGgo=", width: 100, height: 100 })).toMatchObject({
      ok: true, work: { ink: [{ id: "stroke", t0: 0, t1: 0, carried: true }] },
    });
  });

  it("carries a shape through a second continued turn", () => {
    const once = continueSketch([add(180, stroke)]);
    expect(continueSketch(once)).toEqual(once);
  });
});
