import type { BoardEvent, Shape } from "@/lib/inputs/contract";

type Rect = Extract<Shape, { kind: "rect" | "ellipse" }>;

export const rect = (id: string, fields: Partial<Rect> = {}): Rect => ({
  id,
  kind: "rect",
  color: "ink",
  width: "medium",
  t0: 0,
  t1: 0,
  carried: false,
  x: 0,
  y: 0,
  w: 100,
  h: 100,
  ...fields,
});

export const add = (t: number, shape: Shape): BoardEvent => ({ t, op: "add", shape });

export const remove = (t: number, id: string, cause: "erase" | "undo"): BoardEvent => ({
  t,
  op: "remove",
  ids: [id],
  cause,
});
