import { failureMessage, NO_INPUT } from "@/lib/voice/messages";
import type { VoiceState } from "@/lib/voice/voiceState";

export type VoiceAlert = { text: string; retry: "Try again" | "Resume" | null; wordsMissing: boolean };

/** What is wrong with the microphone or the transcription, in words the student can act on. */
export const voiceAlert = (state: VoiceState): VoiceAlert | null => {
  if (state.name === "failed") {
    return { ...failureMessage(state, navigator), wordsMissing: state.failure === "incomplete" };
  }
  if (state.name === "listening" && state.signal === "no_input") return { text: NO_INPUT, retry: null, wordsMissing: false };
  return null;
};
