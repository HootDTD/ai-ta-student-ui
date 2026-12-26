import { z } from "zod";
import { courseIdSchema } from "./askRequest";

export const speechStatusSchema = z.object({ available: z.boolean() });

export const speechTokenRequestSchema = z.object({ notice: z.literal("voice-2"), search_space_id: courseIdSchema });

export const speechTokenSchema = z.object({ token: z.string().startsWith("ek_"), expires_at: z.int().positive() });

export type SpeechTokenRequest = z.infer<typeof speechTokenRequestSchema>;
