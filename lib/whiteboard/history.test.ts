import { describe, expect, it } from "vitest";
import { boardEventSchema } from "@/lib/inputs/contract";
import type { BoardEvent } from "@/lib/inputs/contract";
import { visibleShapes } from "@/lib/inputs/timeline";
import { moveShapes } from "./geometry";
import { readHistory, redo, undo } from "./history";
import { addShapes, clearBoard, eraseShapes, updateShapes } from "./scene";
import { box, ink, line } from "./tests/shapes";

const a = box("a");
const b = line("b");
const drawn = addShapes(addShapes([], [a], 100), [b], 200);

const depth = (events: BoardEvent[]) => {
  const { undoable, redoable } = readHistory(events);
  return [undoable.length, redoable.length];
};
const visibleIds = (events: BoardEvent[]) => visibleShapes(events).map(({ id }) => id);

describe("undo and redo (W-17)", () => {
  it("appends the inverse of the last gesture and leaves the log before it alone", () => {
    const undone = undo(drawn, 300);
    expect(undone).toEqual([...drawn, { t: 300, op: "remove", ids: ["b"], cause: "undo" }]);
    expect(redo(undone, 400)).toEqual([...undone, { t: 400, op: "restore", ids: ["b"] }]);
  });

  it("does nothing at either end", () => {
    expect(undo([], 10)).toEqual([]);
    expect(redo(drawn, 300)).toEqual(drawn);
  });

  it("treats a gesture on several shapes as one entry", () => {
    const moved = updateShapes(drawn, moveShapes([a, b], 5, 7), 300);
    expect(depth(moved)).toEqual([3, 0]);
    expect(visibleShapes(moved)).toEqual([box("a", { x: 5, y: 7, t1: 300 }), line("b", { from: [5, 7], to: [105, 7], t1: 300 })]);

    const undone = undo(moved, 400);
    expect(visibleShapes(undone)).toEqual([a, b]);
    expect(visibleShapes(redo(undone, 500))).toEqual(visibleShapes(moved));
  });

  it("clears the board as one undoable removal", () => {
    const cleared = clearBoard(drawn, 300);
    expect(cleared).toEqual([...drawn, { t: 300, op: "remove", ids: ["a", "b"], cause: "erase" }]);
    expect(depth(cleared)).toEqual([3, 0]);
    expect(visibleIds(undo(cleared, 400))).toEqual(["a", "b"]);
    expect(clearBoard(cleared, 400)).toBe(cleared);
  });

  it("walks the whole session back and forward", () => {
    const edited = eraseShapes(updateShapes(drawn, [{ ...a, color: "red" }], 300), ["b"], 400);
    const full = clearBoard(addShapes(edited, [ink("c", [[0, 0, 0.5, 500]])], 500), 600);
    let events = full;
    for (let step = 1; step <= 6; step += 1) events = undo(events, 600 + step);
    expect(visibleIds(events)).toEqual([]);
    expect(depth(events)).toEqual([0, 6]);

    for (let step = 1; step <= 5; step += 1) events = redo(events, 700 + step);
    expect(visibleIds(events)).toEqual(["a", "c"]);
    expect(visibleShapes(redo(events, 800))).toEqual(visibleShapes(full));
  });

  it("drops what was undone once something new is drawn", () => {
    expect(depth(addShapes(undo(drawn, 300), [box("c")], 400))).toEqual([2, 0]);
  });

  it("keeps apart gestures that end in the same millisecond", () => {
    const events = addShapes(addShapes([], [a], 100), [b], 100);
    expect(events.map(({ t }) => t)).toEqual([100, 101]);
    expect(visibleIds(undo(events, 100))).toEqual(["a"]);
  });

  it("does not take moving a shape back by hand for an undo", () => {
    const there = updateShapes(drawn, moveShapes([a], 1, 0), 300);
    const back = updateShapes(there, moveShapes(visibleShapes(there).slice(0, 1), -1, 0), 400);
    expect(depth(back)).toEqual([4, 0]);
  });

  it("survives the log being stored and read back (W-5)", () => {
    const log = undo(updateShapes(drawn, [{ ...a, color: "red" }], 300), 400);
    const stored = boardEventSchema.array().parse(JSON.parse(JSON.stringify(log)));
    expect(depth(stored)).toEqual([2, 1]);
  });

  it("does not undo shapes carried from an earlier turn", () => {
    const seeded = addShapes([], [box("old", { carried: true }), line("older", { carried: true })], 0);
    expect(depth(seeded)).toEqual([0, 0]);
    expect(visibleIds(undo(addShapes(seeded, [a], 100), 200))).toEqual(["old", "older"]);
  });
});
