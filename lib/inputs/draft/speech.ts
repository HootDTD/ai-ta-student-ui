import type { SpeechItem } from "@/lib/inputs/contract";
import type { SpokenText } from "./dictation";

/** The spoken phrases with their times, and their words as the text has them now. */
export const toSpeech = ({ text, phrases, segments }: SpokenText): SpeechItem[] =>
  segments.map((segment) => ({
    ...segment,
    text: phrases
      .filter(({ segmentId }) => segmentId === segment.id)
      .map(({ start, end }) => text.slice(start, end).trim())
      .join(" "),
  }));

/** Everything that was spoken, in the order of the text. */
export const spokenWords = ({ text, phrases }: SpokenText): string =>
  [...phrases].sort((a, b) => a.start - b.start).map(({ start, end }) => text.slice(start, end)).join(" ");
