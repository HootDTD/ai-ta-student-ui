import { describe, expect, it } from "vitest";
import { sample, toolBoard } from "../tests/gestures";
import { shapeTool } from "./shape";

const press = (input: "mouse" | "touch" = "mouse") => ({ id: "a", input, sample: sample([10, 10], 100) });
const base = { id: "a", color: "blue", width: "bold", carried: false, t0: 100, t1: 150 };

describe("shape tools (W-13)", () => {
  it("draws from the press to the newest point", () => {
    const gesture = shapeTool("rect")(press(), toolBoard()).move([sample([40, 20], 108), sample([110, 60], 116)], toolBoard());
    expect(gesture.preview([]).drawn).toMatchObject([{ kind: "rect", x: 10, y: 10, w: 100, h: 50 }]);
    expect(gesture.end(150)).toEqual({ do: "add", shapes: [{ ...base, kind: "rect", x: 10, y: 10, w: 100, h: 50 }] });
  });

  it("constrains while Shift is held and stops when it is let go", () => {
    const shifted = { ...sample([110, 60], 116), shift: true };
    const gesture = shapeTool("ellipse")(press(), toolBoard()).move([shifted], toolBoard());
    expect(gesture.end(150)).toMatchObject({ shapes: [{ w: 100, h: 100 }] });
    expect(gesture.move([sample([110, 60], 120)], toolBoard()).end(150)).toMatchObject({ shapes: [{ w: 100, h: 50 }] });
  });

  it("starts a drag after 4 px of a mouse and 6 px of a finger, and stays in it", () => {
    const drag = (input: "mouse" | "touch", distance: number) =>
      shapeTool("line")(press(input), toolBoard()).move([sample([10 + distance, 10], 108)], toolBoard());
    expect(drag("mouse", 3).preview([]).drawn).toEqual([]);
    expect(drag("mouse", 4).preview([]).drawn).toHaveLength(1);
    expect(drag("touch", 5).preview([]).drawn).toEqual([]);
    expect(drag("touch", 6).preview([]).drawn).toHaveLength(1);
    expect(drag("mouse", 50).move([sample([12, 10], 116)], toolBoard()).end(150)).toMatchObject({ shapes: [{ to: [12, 10] }] });
  });

  it("places a default shape of a fixed screen size on a click", () => {
    const board = toolBoard({ view: { origin: [0, 0], scale: 2 } });
    expect(shapeTool("arrow")(press(), board).end(150)).toEqual({
      do: "add",
      shapes: [{ ...base, kind: "arrow", from: [-30, 10], to: [50, 10] }],
    });
  });
});
