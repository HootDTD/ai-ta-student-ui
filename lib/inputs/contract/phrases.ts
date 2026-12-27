import { z } from "zod";
import { timeSchema } from "./board";

const textOffset = z.int().nonnegative();

export const segmentSchema = z.object({ id: z.string(), t0: timeSchema, t1: timeSchema });

export const phraseRangeSchema = z.object({ segmentId: z.string(), start: textOffset, end: textOffset });

export type Segment = z.infer<typeof segmentSchema>;
export type PhraseRange = z.infer<typeof phraseRangeSchema>;
