import { limits } from "@/lib/inputs/contract";
import type { SpeechItem } from "@/lib/inputs/contract";

const idsNearestToPrevious = (speech: SpeechItem[], count: number): Set<string> => {
  const gaps: { id: string; gap: number }[] = [];
  let previousEnd = 0;
  for (const { id, t0, t1 } of speech) {
    gaps.push({ id, gap: t0 - previousEnd });
    previousEnd = t1;
  }
  const nearest = gaps.slice(1).sort((a, b) => a.gap - b.gap).slice(0, count);
  return new Set(nearest.map(({ id }) => id));
};

export const mergeToLimit = (speech: SpeechItem[]): SpeechItem[] => {
  const joined = idsNearestToPrevious(speech, Math.max(0, speech.length - limits.segments));
  const merged: SpeechItem[] = [];
  for (const segment of speech) {
    const previous = merged.at(-1);
    if (previous !== undefined && joined.has(segment.id)) {
      merged.splice(-1, 1, { ...previous, t1: segment.t1, text: `${previous.text} ${segment.text}` });
    } else {
      merged.push(segment);
    }
  }
  return merged;
};
