import { z } from "zod";
import { courseIdSchema, workSchema } from "./askRequest";

const seq = z.int().nonnegative();

export const observeRequestSchema = z.object({
  search_space_id: courseIdSchema,
  seq,
  asked: z.boolean(),
  impasse: z.boolean(),
  work: workSchema,
  recent_reactions: z.array(z.string()),
});

const reactionSchema = z.object({
  seq,
  kind: z.enum(["acknowledge", "hint"]),
  text: z.string().min(1),
  target: z.string().nullable(),
});

export const liveEventSchema = z.discriminatedUnion("event", [
  z.object({ event: z.literal("reaction"), data: reactionSchema }),
  z.object({ event: z.literal("quiet"), data: z.object({ seq }) }),
  z.object({ event: z.literal("error"), data: z.object({ seq, code: z.string() }) }),
]);

export type ObserveRequest = z.infer<typeof observeRequestSchema>;
export type Reaction = z.infer<typeof reactionSchema>;
