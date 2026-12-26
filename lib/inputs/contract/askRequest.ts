import { z } from "zod";
import { inkColorSchema, timeSchema } from "./board";
import { limits } from "./limits";

const PNG_DATA_URL_START = "data:image/png;base64,iVBORw0KGgo";

export const courseIdSchema = z.int().positive();

const time = timeSchema.max(limits.timeMs);
const fraction = z.number().min(0).max(1);
const edge = z.int().positive().max(limits.sketchEdgePx);

const startsBeforeItEnds = ({ t0, t1 }: { t0: number; t1: number }) => t0 <= t1;
const timeOrder = { path: ["t0"], message: "t0 is after t1" };

const decodedBytes = (dataUrl: string) => {
  const base64 = dataUrl.slice(dataUrl.indexOf(",") + 1).replace(/=+$/, "");
  return Math.floor((base64.length * 3) / 4);
};

const attachmentSchema = z.object({
  name: z.string(),
  mime: z.string(),
  data_url: z.string().startsWith("data:image/"),
});

const sketchImageSchema = z.object({
  data_url: z
    .string()
    .startsWith(PNG_DATA_URL_START, "sketch is not a PNG")
    .refine((dataUrl) => decodedBytes(dataUrl) <= limits.sketchBytes, "sketch is too large"),
  width: edge,
  height: edge,
});

const speechItemSchema = z
  .object({ id: z.string(), t0: time, t1: time, text: z.string() })
  .refine(startsBeforeItEnds, timeOrder);

const inkItemSchema = z
  .object({
    id: z.string(),
    t0: time,
    t1: time,
    kind: z.enum(["ink", "rect", "ellipse", "line", "arrow", "text"]),
    color: inkColorSchema,
    bbox: z.tuple([fraction, fraction, fraction, fraction]),
    text: z.string().nullable(),
    removed_at: time.nullable(),
    carried: z.boolean(),
  })
  .refine(startsBeforeItEnds, timeOrder);

export const workSchema = z
  .object({
    sketch: sketchImageSchema.nullable(),
    speech: z.array(speechItemSchema).max(limits.segments),
    ink: z.array(inkItemSchema).max(limits.inkItems),
    confirmed_reading: z.object({ lines: z.array(z.string()), diagram: z.array(z.string()) }).nullable(),
  })
  .refine(({ sketch, ink }) => sketch !== null || ink.length === 0, {
    path: ["ink"],
    message: "ink without a sketch",
  });

export const askRequestSchema = z
  .object({
    chat_id: z.string().min(1),
    search_space_id: courseIdSchema,
    question: z.string(),
    attachments: z.array(attachmentSchema),
    work: workSchema.optional(),
  })
  .refine(
    ({ question, attachments, work }) => question.trim() !== "" || attachments.length > 0 || work !== undefined,
    { path: ["question"], message: "nothing was asked" },
  );

export type SketchImage = z.infer<typeof sketchImageSchema>;
export type SpeechItem = z.infer<typeof speechItemSchema>;
export type InkItem = z.infer<typeof inkItemSchema>;
export type Work = z.infer<typeof workSchema>;
export type ConfirmedReading = NonNullable<Work["confirmed_reading"]>;
export type AskRequest = z.infer<typeof askRequestSchema>;
