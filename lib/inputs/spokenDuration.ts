import type { SpeechItem } from "@/lib/inputs/contract";
import { formatDuration } from "@/lib/voice/messages";

export const spokenDuration = (speech: Pick<SpeechItem, "t0" | "t1">[]): string =>
  formatDuration(Math.round(speech.reduce((total, { t0, t1 }) => total + t1 - t0, 0) / 1_000));
