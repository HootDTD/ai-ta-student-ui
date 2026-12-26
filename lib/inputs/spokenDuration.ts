import type { SpeechItem } from "@/lib/inputs/contract";

export const spokenDuration = (speech: Pick<SpeechItem, "t0" | "t1">[]): string => {
  const seconds = Math.round(speech.reduce((total, { t0, t1 }) => total + t1 - t0, 0) / 1_000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
};
