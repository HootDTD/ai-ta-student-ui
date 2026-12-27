import { expect, it } from "vitest";
import { sample, toolBoard } from "../tests/gestures";
import { text as label } from "../tests/shapes";
import { text } from "./text";

it("opens an empty text centred on the height of the press", () => {
  expect(text({ id: "a", input: "mouse", sample: sample([50, 40], 100) }, toolBoard()).end(150)).toMatchObject({
    do: "edit",
    shape: { id: "a", kind: "text", x: 50, y: 30, text: "", size: 20, t0: 100, color: "blue" },
  });
});

it("reopens a text it is pressed on", () => {
  const existing = label("t", { x: 40, y: 30 });
  const board = toolBoard({ shapes: [existing] });
  expect(text({ id: "a", input: "touch", sample: sample([50, 40], 0) }, board).end(10)).toEqual({ do: "edit", shape: existing });
});
