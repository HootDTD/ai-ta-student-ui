import { expect, it } from "vitest";
import { sample, toolBoard } from "../tests/gestures";
import { line } from "../tests/shapes";
import { eraser } from "./eraser";

const post = (id: string, x: number) => line(id, { from: [x, 0], to: [x, 100] });
const start = { id: "gesture", input: "mouse", sample: sample([0, 50], 0) } as const;

it("collects each shape it crosses, even between two distant samples", () => {
  const board = toolBoard({ shapes: [post("a", 100), post("b", 200), post("c", 900)] });
  const gesture = eraser(start, board).move([sample([400, 50], 10)], board).move([sample([0, 50], 20)], board);
  expect(gesture.preview([])).toEqual({ drawn: [], dimmed: ["a", "b"], view: null });
  expect(gesture.end(30)).toEqual({ do: "erase", ids: ["a", "b"] });
});

it("reaches the same distance on screen at every zoom, and further with a finger", () => {
  const board = toolBoard({ shapes: [post("a", 15)] });
  const dimmed = (scale: number, input: "mouse" | "touch") =>
    eraser({ ...start, input }, { ...board, view: { origin: [0, 0], scale } }).preview([]).dimmed;
  expect(dimmed(1, "mouse")).toEqual([]);
  expect(dimmed(1, "touch")).toEqual(["a"]);
  expect(dimmed(0.5, "mouse")).toEqual(["a"]);
});
