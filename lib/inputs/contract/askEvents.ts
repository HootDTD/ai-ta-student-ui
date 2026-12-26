import { z } from "zod";

const statusSchema = z.object({
  stage: z.enum(["understanding", "vision", "retrieving", "analyzing", "formatting"]),
  message: z.string(),
});

export const readingSchema = z.object({
  summary: z.string(),
  lines: z.array(z.object({ text: z.string(), confidence: z.enum(["high", "low"]) })),
  diagram: z.array(z.string()),
  conflicts: z.array(z.string()),
});

export const interpretationSchema = readingSchema.extend({ saved: z.boolean() });

const errorSchema = z.object({
  code: z.enum(["invalid_attachment", "sketch_unreadable", "pipeline_failed"]).optional(),
  message: z.string(),
});

const deltaSchema = z.object({ text: z.string() });
const answerSchema = z.object({ answer: z.string(), citations: z.array(z.looseObject({ label: z.string() })) });

export const askEventSchema = z.discriminatedUnion("event", [
  z.object({ event: z.literal("status"), data: statusSchema }),
  z.object({ event: z.literal("interpretation"), data: interpretationSchema }),
  z.object({ event: z.literal("reasoning"), data: deltaSchema }),
  z.object({ event: z.literal("token"), data: deltaSchema }),
  z.object({ event: z.literal("answer"), data: answerSchema }),
  z.object({ event: z.literal("error"), data: errorSchema }),
]);

export type AskEvent = z.infer<typeof askEventSchema>;
export type AskErrorCode = NonNullable<z.infer<typeof errorSchema>["code"]>;
export type Reading = z.infer<typeof readingSchema>;
export type Interpretation = z.infer<typeof interpretationSchema>;
