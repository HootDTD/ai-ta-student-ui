import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Shape } from "@/lib/inputs/contract";
import { addShapes } from "./scene";
import { openBoard, stubStorage } from "./tests/board";
import { sample } from "./tests/gestures";
import { box, text } from "./tests/shapes";

const open = (shapes: Shape[] = [box("a"), box("b", { x: 200 })]) => openBoard(addShapes([], shapes, 0));
type Board = ReturnType<typeof open>;

const drawRect = (board: Board, input: "mouse" | "pen" | "touch") => {
  board.setTool("rect");
  board.begin(input, false, sample([0, 0], 5));
  board.finish(25);
};
const idsOf = (board: Board) => board.read().shapes.map(({ id }) => id);

beforeEach(stubStorage);
afterEach(() => { vi.unstubAllGlobals(); });

describe("after a shape is drawn (W-14)", () => {
  it("returns to Select with the shape selected for a mouse", () => {
    const board = open([]);
    drawRect(board, "mouse");
    expect(board.read()).toMatchObject({ tool: "select", selection: idsOf(board) });
  });

  it.each(["pen", "touch"] as const)("keeps the tool for a %s", (input) => {
    const board = open([]);
    drawRect(board, input);
    expect(board.read()).toMatchObject({ tool: "rect", selection: [] });
  });

  it("keeps a locked tool until Escape unlocks it, then goes to Select (W-7)", () => {
    const board = open([]);
    board.setKeepTool(true);
    drawRect(board, "mouse");
    expect(board.read()).toMatchObject({ tool: "rect", selection: [], keepTool: true });
    board.stepBack();
    expect(board.read()).toMatchObject({ tool: "rect", keepTool: false });
    board.stepBack();
    expect(board.read().tool).toBe("select");
  });

  it("goes from the pen straight to Select and leaves the setting on, because a pen is never locked (W-7)", () => {
    const board = open([]);
    board.setKeepTool(true);
    board.stepBack();
    expect(board.read()).toMatchObject({ tool: "select", keepTool: true });
  });
});

describe("a selection", () => {
  it("takes a colour and a width as one undo entry each, and ignores a repeated choice (W-18)", () => {
    const board = open();
    board.selectAll();
    board.setStyle({ color: "red" });
    board.setStyle({ color: "red" });
    board.setStyle({ width: "bold" });
    expect(board.read().shapes).toMatchObject([{ color: "red", width: "bold" }, { color: "red", width: "bold" }]);
    board.undo();
    expect(board.read().shapes).toMatchObject([{ color: "red", width: "medium" }, { color: "red", width: "medium" }]);
    board.undo();
    expect(board.read().shapes).toMatchObject([{ color: "ink" }, { color: "ink" }]);
  });

  it("changes only the style of new work when nothing is selected", () => {
    const board = open();
    const { events } = board.read();
    board.setStyle({ color: "red" });
    expect(board.read()).toMatchObject({ style: { color: "red", width: "medium" } });
    expect(board.read().events).toBe(events);
  });

  it("moves with the arrow keys as one undo entry per hold", () => {
    const board = open();
    board.select(["a"]);
    const { events } = board.read();
    for (let repeat = 0; repeat < 5; repeat += 1) board.nudge(10, 1);
    expect(board.preview()?.drawn).toMatchObject([{ id: "a", x: 50, y: 5 }]);
    expect(board.read().events).toBe(events);
    board.finishNudge();
    expect(board.read().shapes).toMatchObject([{ x: 50, y: 5 }, { x: 200 }]);
    board.undo();
    expect(board.read().shapes).toMatchObject([{ x: 0, y: 0 }, { x: 200 }]);
  });

  it("pastes new work beside the last copy, never marked as carried", () => {
    const board = open([box("a", { carried: true })]);
    board.select(["a"]);
    board.copy();
    board.paste();
    board.paste();
    expect(board.read().shapes).toMatchObject([
      { id: "a", x: 0, carried: true },
      { x: 16, y: 16, carried: false },
      { x: 32, y: 32, carried: false },
    ]);
    expect(new Set(idsOf(board)).size).toBe(3);
    expect(board.read().selection).toEqual(idsOf(board).slice(2));
  });

  it("ends when another tool is chosen", () => {
    const board = open();
    board.selectAll();
    board.setTool("pen");
    expect(board.read().selection).toEqual([]);
  });

  it("starts no placing after it has been undone", () => {
    const board = open([]);
    drawRect(board, "mouse");
    board.setPlacing(true);
    board.undo();
    board.begin("mouse", false, sample([300, 300], 40));
    board.finish(50);
    expect(board.read().shapes).toEqual([]);
  });
});

describe("text (W-15)", () => {
  const written = { text: "F = ma", w: 60, h: 24 };
  const openText = (board: Board) => {
    board.setTool("text");
    board.begin("touch", false, sample([50, 40], 5));
    board.finish(25);
  };

  it("adds what was written once, and returns to Select with it selected", () => {
    const board = open([]);
    openText(board);
    board.write(written);
    expect(board.read().events).toEqual([]);
    board.finishText();
    board.finishText();
    expect(board.read().shapes).toMatchObject([{ kind: "text", x: 50, ...written }]);
    expect(board.read()).toMatchObject({ tool: "select", selection: idsOf(board), editing: null });
  });

  it("keeps writing texts while the tool is locked (W-14)", () => {
    const board = open([]);
    board.setKeepTool(true);
    openText(board);
    board.write(written);
    board.finishText();
    expect(board.read()).toMatchObject({ tool: "text", selection: [] });
  });

  it("discards an empty text without a trace", () => {
    const board = open([]);
    openText(board);
    board.write({ ...written, text: " \n" });
    board.finishText();
    expect(board.read()).toMatchObject({ events: [], selection: [] });
  });

  it("changes, leaves or removes a text that is opened again", () => {
    const original = text("t");
    const board = open([original]);
    const { events } = board.read();
    board.edit(original);
    expect(board.preview()?.drawn).toMatchObject([{ id: "t", text: "" }]);
    board.finishText();
    expect(board.read().events).toBe(events);
    board.edit(original);
    board.write(written);
    board.finishText();
    expect(board.read().shapes).toMatchObject([{ id: "t", ...written }]);
    board.edit(original);
    board.write({ ...written, text: "" });
    board.finishText();
    expect(board.read().shapes).toEqual([]);
  });

  it("is kept when the board closes while it is being written (W-7)", () => {
    const board = open([]);
    openText(board);
    board.write(written);
    board.settle();
    expect(board.read().shapes).toMatchObject([written]);
  });
});

it("remembers in the browser that character keys are off (W-10)", () => {
  expect(open().read().characterKeys).toBe(true);
  open().setCharacterKeys(false);
  expect(open().read().characterKeys).toBe(false);
});
