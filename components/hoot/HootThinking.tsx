"use client";
import { useEffect, useState } from "react";
import { RollingLine } from "@/components/wait/RollingLine";
import { StageTrail } from "@/components/wait/StageTrail";

export interface HootThinkingProps {
  /** Server `status.message` (or the "Thinking…" fallback). */
  message: string;
  /** Trail words reached so far, in arrival order. */
  stages: readonly string[];
  /** A sketch is being answered, which takes longer: after 20 s the wait says so. */
  work?: boolean;
}

const LONG_WAIT_MS = 20_000;

/** DESIGN.md 6.1 wait body: rolling stage sentence + trail. Visual only; the transcript owns the live region. */
export function HootThinking({ message, stages, work }: HootThinkingProps) {
  const [isLong, setIsLong] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setIsLong(true), LONG_WAIT_MS);
    return () => clearTimeout(timer);
  }, []);
  return <div className="hoot-wait" aria-hidden="true">
    <div className="wait__line"><RollingLine text={message.replaceAll("...", "…")} /></div>
    <StageTrail stages={stages} />
    {work && isLong && <p className="wait__note t-small">Still working</p>}
  </div>;
}

/** SSE `status.stage` → trail word. Unknown stages add no word. */
export const HOOT_STAGE_WORDS: Readonly<Record<string, string>> = {
  understanding: "Reading your work",
  vision: "Reading images",
  retrieving: "Searching",
  analyzing: "Analyzing",
  formatting: "Preparing",
};
