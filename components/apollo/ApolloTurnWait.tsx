"use client";

import { RollingLine } from "@/components/wait/RollingLine";
import { StageTrail } from "@/components/wait/StageTrail";

/**
 * SSE `working` stage token → trail word (DESIGN.md 6.2). `grading` is NOT
 * here: it latches `turn.grading` and the dock's grading wait narrates it.
 * Unknown tokens add no word; the sentence still shows the server message.
 */
export const APOLLO_STAGE_WORDS: Readonly<Record<string, string>> = {
  accepted: "Listening",
  reading: "Reading",
  thinking: "Thinking",
};

/** Append the trail word for `stage`, if it maps to one and is not already the current word. */
export function nextTrail(trail: readonly string[], stage: string): string[] {
  const word = APOLLO_STAGE_WORDS[stage];
  if (!word || trail[trail.length - 1] === word || trail.includes(word)) return [...trail];
  return [...trail, word];
}

/**
 * Body of the in-flight Apollo (or Ask-mode Hoot) row: the server's own
 * message as a rolling sentence, the stage trail under it (height reserved
 * from mount). Both are aria-hidden; the transcript's single persistent
 * `role="status"` paragraph carries the sentence for screen readers.
 */
export default function ApolloTurnWait({
  sentence,
  stages,
}: {
  sentence: string;
  stages: readonly string[];
}) {
  return (
    <div className="apollo-turn-wait">
      <div className="wait__line" aria-hidden="true">
        <RollingLine text={sentence.replaceAll("...", "…")} />
      </div>
      <StageTrail stages={stages} />
    </div>
  );
}
