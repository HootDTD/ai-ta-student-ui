import { expect, it } from "vitest";
import { sample, toolBoard } from "../tests/gestures";
import { pen } from "./pen";

const start = { id: "a", input: "pen", sample: sample([1.23456, 2], 100) } as const;

it("draws predicted samples but never stores them", () => {
  const gesture = pen(start, toolBoard()).move([sample([5, 6], 108), sample([9, 6], 112)], toolBoard());
  const points = [[1.23, 2, 0.5, 100], [5, 6, 0.5, 108], [9, 6, 0.5, 112]];
  expect(gesture.preview([sample([12, 6], 116)]).drawn).toMatchObject([{ id: "a", points: [...points, [12, 6, 0.5, 116]] }]);
  expect(gesture.end(120)).toEqual({
    do: "add",
    shapes: [{ id: "a", kind: "ink", input: "pen", color: "blue", width: "bold", carried: false, t0: 100, t1: 120, points }],
  });
});

it("makes a dot of a contact that does not move", () => {
  expect(pen(start, toolBoard()).end(150)).toMatchObject({ shapes: [{ points: [[1.23, 2, 0.5, 100]] }] });
});
