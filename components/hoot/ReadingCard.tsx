import { useState } from "react";
import { Disclosure } from "@/components/ui/Disclosure";
import type { Reading } from "@/lib/inputs/contract";
import { type ReadingActions, ReadingCorrection } from "./ReadingCorrection";
import { ReadingText } from "./ReadingText";

/** "What Hoot read" (S-2): open by itself when Hoot was unsure. Without `actions`, as in a loaded chat, it is read only. */
export function ReadingCard({ reading, actions }: { reading: Reading; actions: ReadingActions | null }) {
  const { summary, lines, diagram, conflicts } = reading;
  const [hasDoubts] = useState(conflicts.length > 0 || lines.some(({ confidence }) => confidence === "low"));
  const isMore = actions !== null || conflicts.length + diagram.length + lines.length > 0;
  return (
    <div className="reading" role="group" aria-label="What Hoot read">
      <p className="t-label">What Hoot read</p>
      <ReadingText>{summary}</ReadingText>
      {isMore && (
        <Disclosure summary="Details" defaultOpen={hasDoubts} landmark={false}>
          <div className="reading__details">
            {conflicts.length > 0 && (
              <div className="notice" data-tone="warning">
                <p className="t-small">Your words and your work differ</p>
                {conflicts.map((conflict, index) => <ReadingText key={index}>{conflict}</ReadingText>)}
              </div>
            )}
            {diagram.length > 0 && (
              <div>
                <p className="t-small">Diagram</p>
                <ul>{diagram.map((part, index) => <li key={index}><ReadingText>{part}</ReadingText></li>)}</ul>
              </div>
            )}
            {actions !== null && <ReadingCorrection reading={reading} {...actions} />}
            {actions === null && lines.length > 0 && (
              <div>
                <p className="t-small">Lines</p>
                <ul>
                  {lines.map(({ text, confidence }, index) => (
                    <li key={index} className="reading__line">
                      <ReadingText>{text}</ReadingText>
                      {confidence === "low" && <span className="t-small">Hard to read</span>}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </Disclosure>
      )}
    </div>
  );
}
