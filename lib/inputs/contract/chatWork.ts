import { z } from "zod";
import { readingSchema } from "./askEvents";
import { workSchema } from "./askRequest";

/** What the server stores as the text of a work turn that had none. */
export const SKETCHED_QUESTION = "[sketched question]";

export const chatWorkSchema = z.object({
  speech: workSchema.shape.speech,
  ink: workSchema.shape.ink,
  sketch: z.object({ width: z.int().positive(), height: z.int().positive() }).nullable(),
  reading: readingSchema,
});

export type ChatWork = z.infer<typeof chatWorkSchema>;
