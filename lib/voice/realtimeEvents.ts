import { z } from "zod";

const eventSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("session.created") }),
  z.object({ type: z.literal("input_audio_buffer.committed"), item_id: z.string() }),
  z.object({ type: z.literal("conversation.item.input_audio_transcription.delta"), item_id: z.string(), delta: z.string() }),
  z.object({ type: z.literal("conversation.item.input_audio_transcription.completed"), item_id: z.string(), transcript: z.string() }),
  z.object({ type: z.literal("conversation.item.input_audio_transcription.failed") }),
  z.object({ type: z.literal("error") }),
]);

const messageSchema = z
  .string()
  .transform((text, context): unknown => {
    try {
      return JSON.parse(text);
    } catch (error) {
      if (!(error instanceof SyntaxError)) throw error;
      context.addIssue("not JSON");
      return z.NEVER;
    }
  })
  .pipe(eventSchema);

export type RealtimeEvent = z.infer<typeof eventSchema> | { type: "malformed" };

export const parseRealtimeEvent = (message: unknown): RealtimeEvent | null => {
  const parsed = messageSchema.safeParse(message);
  if (parsed.success) return parsed.data;
  const unknownType = parsed.error.issues.some(({ path }) => path.at(0) === "type");
  return unknownType ? null : { type: "malformed" };
};
