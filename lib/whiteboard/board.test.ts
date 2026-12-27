import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { BoardEngine } from "./board";
import { addShapes } from "./scene";
import { openBoard, stubStorage } from "./tests/board";
import { sample } from "./tests/gestures";
import { box, ink } from "./tests/shapes";
import { toBoard } from "./tools/hand";

const open = (events = addShapes([], [box("a"), box("b", { x: 200 })], 0)) => openBoard(events);

const openAfterTwoGestures = () => open(addShapes(addShapes([], [box("a")], 0), [box("b", { x: 200 })], 1));

const openMidStroke = () => {
  const board = open([]);
  board.begin("pen", false, sample([10, 10], 5));
  board.extend([sample([40, 20], 15)], [sample([50, 25], 20)]);
  return board;
};

beforeEach(stubStorage);
afterEach(() => { vi.unstubAllGlobals(); });

describe("board", () => {
  it("opens with the pen and adds one event per stroke", () => {
    const board = openMidStroke();
    expect(board.read()).toMatchObject({ strokeActive: true, events: [] });
    expect(board.strokeBounds()).toEqual([10, 10, 40, 20]);

    board.finish(25);
    expect(board.read()).toMatchObject({ strokeActive: false, events: [{ t: 25, op: "add", shape: { kind: "ink", t0: 5, t1: 25 } }] });
    expect([board.preview(), board.strokeBounds()]).toEqual([null, null]);
  });

  it("forgets predicted samples and rests on the newest stored one", () => {
    const board = openMidStroke();
    const repaint = vi.fn();
    board.subscribe(repaint);
    board.forgetPredicted();
    board.forgetPredicted();
    expect(repaint).toHaveBeenCalledTimes(1);
    expect(board.preview()?.drawn).toMatchObject([{ points: [[10, 10, 0.5, 5], [40, 20, 0.5, 15]] }]);
  });

  it("erases with the eraser end and returns to the pen (W-12)", () => {
    const board = open();
    board.begin("pen", true, sample([0, 30], 5));
    expect(board.preview()?.dimmed).toEqual(["a"]);
    board.finish(25);
    expect(board.read().shapes.map(({ id }) => id)).toEqual(["b"]);
    expect(board.read().tool).toBe("pen");
  });

  it("clears, undoes and redoes", () => {
    const board = open();
    board.clear();
    expect(board.read().shapes).toEqual([]);
    board.undo();
    expect(board.read().shapes).toHaveLength(2);
    board.redo();
    expect(board.read().shapes).toEqual([]);
  });

  it.each([
    ["erased", ["a"], (board: BoardEngine) => board.remove(), (board: BoardEngine) => board.undo()],
    ["cleared", ["a"], (board: BoardEngine) => board.clear(), (board: BoardEngine) => board.undo()],
    ["undone", ["b"], (board: BoardEngine) => board.undo(), (board: BoardEngine) => board.redo()],
  ])("a selected shape that is %s leaves the selection and comes back unselected", (_, selected, take, giveBack) => {
    const board = openAfterTwoGestures();
    board.select(selected);
    take(board);
    expect(board.read().selection).toEqual([]);
    giveBack(board);
    expect(board.read()).toMatchObject({ selection: [], shapes: [{ id: "a" }, { id: "b" }] });
  });

  it("keeps the rest of the selection when one selected shape is undone", () => {
    const board = openAfterTwoGestures();
    board.selectAll();
    board.undo();
    expect(board.read().selection).toEqual(["a"]);
  });

  it("keeps the centre when the canvas changes size (W-29)", () => {
    const board = open();
    board.resize({ width: 820, height: 1_124, clear: { top: 60, bottom: 1_040 } }, "center");
    board.look([0, 0], [-90, 40], 2);
    const center = toBoard(board.read().view, [410, 562]);
    board.resize({ width: 1_180, height: 764, clear: { top: 60, bottom: 680 } }, "center");
    expect(toBoard(board.read().view, [590, 382])).toEqual(center);
  });

  it("remembers pencil mode in the browser and drops the palm that landed first (W-21)", () => {
    const palm = ink("palm", [[0, 0, 0, 800]], { input: "touch", t1: 800 });
    const board = open(addShapes([], [palm], 800));
    board.enterPencilMode(900);
    expect(board.read()).toMatchObject({ pencilMode: true, shapes: [] });
    expect(open().read().pencilMode).toBe(true);
    board.setPencilMode(false);
    expect(open().read().pencilMode).toBe(false);
  });
});
