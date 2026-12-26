import { z } from "zod";

export const inkColorSchema = z.enum(["ink", "grey", "blue", "red", "green", "amber", "violet"]);

export const timeSchema = z.int().nonnegative();
const position = z.tuple([z.number(), z.number()]).readonly();
const inkPoint = z.tuple([z.number(), z.number(), z.number(), timeSchema]).readonly();

const shapeBase = z.object({
  id: z.string(),
  color: inkColorSchema,
  width: z.enum(["fine", "medium", "bold"]),
  t0: timeSchema,
  t1: timeSchema,
  carried: z.boolean(),
});

const box = {
  x: z.number(),
  y: z.number(),
  w: z.number().nonnegative(),
  h: z.number().nonnegative(),
};

const shapeSchema = z.discriminatedUnion("kind", [
  shapeBase.extend({
    kind: z.literal("ink"),
    input: z.enum(["pen", "touch", "mouse"]),
    points: z.array(inkPoint).min(1),
  }),
  shapeBase.extend({ kind: z.enum(["rect", "ellipse"]), ...box }),
  shapeBase.extend({ kind: z.enum(["line", "arrow"]), from: position, to: position }),
  shapeBase.extend({ kind: z.literal("text"), ...box, text: z.string(), size: z.number().positive() }),
]);

export const boardEventSchema = z.discriminatedUnion("op", [
  z.object({ t: timeSchema, op: z.literal("add"), shape: shapeSchema }),
  z.object({ t: timeSchema, op: z.literal("update"), id: z.string(), shape: shapeSchema }),
  z.object({ t: timeSchema, op: z.literal("remove"), ids: z.array(z.string()), cause: z.enum(["erase", "undo"]) }),
  z.object({ t: timeSchema, op: z.literal("restore"), ids: z.array(z.string()) }),
]);

export type InkColor = z.infer<typeof inkColorSchema>;
export type InkPoint = z.infer<typeof inkPoint>;
export type Shape = z.infer<typeof shapeSchema>;
export type BoardEvent = z.infer<typeof boardEventSchema>;
