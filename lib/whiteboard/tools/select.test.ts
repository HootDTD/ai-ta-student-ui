import { describe, expect, it } from "vitest";
import { sample, toolBoard } from "../tests/gestures";
import { box, text } from "../tests/shapes";
import type { Position } from "../geometry";
import { cursorAt, framedShapes, place, select, shownStyle } from "./select";
import type { ToolBoard } from "./tool";

const shapes = [box("a"), box("b", { x: 200 }), text("t", { x: 400 })];
const boardWith = (selection: string[], fields: Partial<ToolBoard> = {}) => toolBoard({ shapes, selection, ...fields });

const press = (board: ToolBoard, at: Position, shift = false, input: "mouse" | "touch" = "mouse") =>
  select({ id: "gesture", input, sample: { ...sample(at, 0), shift } }, board);
const tap = (board: ToolBoard, at: Position, shift = false) => press(board, at, shift).end(10);
const drag = (board: ToolBoard, from: Position, to: Position, shift = false) =>
  press(board, from, shift).move([sample(to, 5)], board);

describe("choosing shapes (W-16)", () => {
  it("selects the shape under a click, and the one drawn last when two overlap", () => {
    expect(tap(boardWith(["b"]), [0, 30])).toEqual({ do: "tap", id: "a" });
    const stacked = toolBoard({ shapes: [box("under"), box("over")] });
    expect(tap(stacked, [0, 30])).toEqual({ do: "tap", id: "over" });
  });

  it("adds and removes a shape with Shift", () => {
    expect(tap(boardWith(["a"]), [200, 30], true)).toEqual({ do: "select", ids: ["a", "b"] });
    expect(tap(boardWith(["a", "b"]), [200, 30], true)).toEqual({ do: "select", ids: ["a"] });
  });

  it("deselects on empty paper unless Shift is held", () => {
    expect(tap(boardWith(["a"]), [150, 200])).toEqual({ do: "select", ids: [] });
    expect(tap(boardWith(["a"]), [150, 200], true)).toEqual({ do: "select", ids: ["a"] });
  });

  it("selects what a marquee encloses, dragged in any direction", () => {
    const gesture = drag(boardWith(["t"]), [350, 100], [-10, -10]);
    expect(gesture.preview([]).drawn).toMatchObject([{ kind: "rect", x: -10, y: -10, w: 360, h: 110 }]);
    expect(gesture.end(10)).toEqual({ do: "select", ids: ["a", "b"] });
    expect(drag(boardWith([]), [250, 100], [-10, -10]).end(10)).toEqual({ do: "select", ids: ["a"] });
    expect(drag(boardWith(["t"]), [350, 100], [-10, -10], true).end(10)).toEqual({ do: "select", ids: ["t", "a", "b"] });
  });

  it("opens a text on the second of two quick taps, and only then (W-15)", () => {
    const tapAt = (tapped: ToolBoard["tapped"], t: number) => press(boardWith(["t"], { tapped }), [410, 10]).end(t);
    const chosen = { do: "tap", id: "t" };
    expect(tapAt(null, 10)).toEqual(chosen);
    expect(tapAt({ id: "t", t: 10 }, 510)).toEqual({ do: "edit", shape: shapes[2] });
    expect(tapAt({ id: "t", t: 10 }, 511)).toEqual(chosen);
    expect(tapAt({ id: "a", t: 10 }, 200)).toEqual(chosen);
  });

  it("shows the style the selected shapes share, and the drawing style without a selection (W-18)", () => {
    const styled = [box("a", { color: "red" }), box("b", { color: "red", width: "fine" }), box("c")];
    const shown = (selection: string[]) => shownStyle(toolBoard({ shapes: styled, selection }));
    expect(shown([])).toEqual({ color: "blue", width: "bold" });
    expect(shown(["a"])).toEqual({ color: "red", width: "medium" });
    expect(shown(["a", "b"])).toEqual({ color: "red", width: null });
    expect(shown(["a", "c"])).toEqual({ color: null, width: "medium" });
  });

  it("frames the shapes a gesture is changing, otherwise the selection", () => {
    const board = boardWith(["a"]);
    const moved = drag(board, [200, 30], [220, 30]).preview([]).drawn;
    expect(framedShapes(board, moved)).toEqual([box("b", { x: 220 })]);
    expect(framedShapes(board, drag(board, [150, 200], [160, 210]).preview([]).drawn)).toEqual([box("a")]);
  });
});

describe("moving and resizing (W-16)", () => {
  it("moves an unselected shape alone and a selected one with the rest", () => {
    expect(drag(boardWith(["b"]), [0, 30], [7, 35]).end(10)).toEqual({ do: "update", shapes: [box("a", { x: 7, y: 5 })] });
    const both = drag(boardWith(["a", "b"]), [0, 30], [7, 35]);
    expect(both.end(10)).toEqual({ do: "update", shapes: [box("b", { x: 207, y: 5 }), box("a", { x: 7, y: 5 })] });
    expect(both.preview([]).drawn).toHaveLength(2);
  });

  it("moves the selection from the empty middle of its frame", () => {
    expect(drag(boardWith(["a"]), [50, 30], [60, 30]).end(10)).toEqual({ do: "update", shapes: [box("a", { x: 10 })] });
  });

  it("resizes from a corner by the distance dragged, not to the pointer", () => {
    expect(drag(boardWith(["a"]), [110, 66], [130, 76]).end(10)).toEqual({ do: "update", shapes: [box("a", { w: 120, h: 70 })] });
    expect(tap(boardWith(["a"]), [110, 66])).toEqual({ do: "none" });
  });

  it("gives a finger larger handles, and none that would cover a small shape", () => {
    const small = toolBoard({ shapes: [box("s", { w: 10, h: 10 })], selection: ["s"] });
    const grab = (board: ToolBoard, at: Position, input: "mouse" | "touch") =>
      press(board, at, false, input).move([sample([at[0] + 20, at[1] + 20], 5)], board).end(10);
    expect(grab(boardWith(["a"]), [125, 85], "touch")).toMatchObject({ do: "update", shapes: [{ w: 120, h: 80 }] });
    expect(grab(boardWith(["a"]), [125, 85], "mouse")).toMatchObject({ do: "select" });
    expect(grab(small, [12, 12], "mouse")).toMatchObject({ do: "update", shapes: [{ x: 20, w: 10 }] });
  });

  it("shows what a press would do in the cursor", () => {
    const board = boardWith(["a"]);
    const cursors = [[108, 68], [108, -8], [50, 30], [0, 30], [200, 30], [150, 200]] as const;
    expect(cursors.map((at) => cursorAt(board, at))).toEqual(["nwse-resize", "nesw-resize", "move", "move", "default", "default"]);
  });

  it("places the centre of the selection at a tap (W-35)", () => {
    const gesture = place({ id: "gesture", input: "touch", sample: sample([300, 200], 0) }, boardWith(["a"]));
    expect(gesture.end(10)).toEqual({ do: "update", shapes: [box("a", { x: 250, y: 170 })] });
  });
});
