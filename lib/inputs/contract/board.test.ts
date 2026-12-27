import { expect, it } from "vitest";
import { boardEventSchema } from "./index";

const stroke = {
  id: "a", color: "ink", width: "medium", t0: 100, t1: 180, carried: false,
  kind: "ink", input: "pen", points: [[0, 0, 0.5, 100], [4, 3, 0.6, 180]],
};
const added = (shape: object) => boardEventSchema.safeParse({ t: 180, op: "add", shape });

it("requires a start, an end and a time for every ink point (TL-2)", () => {
  expect(added(stroke).data).toEqual({ t: 180, op: "add", shape: stroke });

  expect(added({ ...stroke, t0: undefined }).success).toBe(false);
  expect(added({ ...stroke, t1: undefined }).success).toBe(false);
  expect(added({ ...stroke, points: [[0, 0, 0.5, 100], [4, 3, 0.6]] }).success).toBe(false);
});
