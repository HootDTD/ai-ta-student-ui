import { z } from "zod";
import { readingSchema } from "./askEvents";
import { workSchema } from "./askRequest";

export const chatWorkSchema = z.object({
  speech: workSchema.shape.speech,
  ink: workSchema.shape.ink,
  sketch: z.object({ width: z.int().positive(), height: z.int().positive() }).nullable(),
  reading: readingSchema,
});

export type ChatWork = z.infer<typeof chatWorkSchema>;
