"use client";

import { useId, useImperativeHandle, useRef, useState, type Ref } from "react";
import { flushSync } from "react-dom";
import { Plus } from "lucide-react";

import type { ApolloProblem } from "@/lib/apollo/api";
import { hasMarkdown, problemBlocks, type ProblemBlock } from "@/lib/apollo/problemBlocks";
import { upgradeAuthored } from "@/lib/text/asciiMath";
import MathMarkdown from "@/components/MathMarkdown";

/** The slot under the statement that a stage view may portal into. */
export const PROBLEM_ASIDE_ID = "apollo-problem-aside";

interface Props {
  problem: ApolloProblem | null;
  ref?: Ref<ProblemPanelHandle>;
}

export interface ProblemPanelHandle {
  /** Closes the narrow-screen problem. Call it before updating the conversation, and never while React renders. */
  close(): void;
}

/**
 * The problem, whole: a pane beside the conversation on a wide screen, and a bar
 * under the top bar that opens over the transcript on a narrow one. Which of the
 * two it is, CSS decides.
 */
export default function ApolloProblemPanel({ problem, ref }: Props) {
  const [open, setOpen] = useState(false);
  const bodyId = useId();
  const barRef = useRef<HTMLButtonElement>(null);

  // Committed at once, ahead of the caller's own updates: rows that re-render while the transcript
  // is still collapsed would slide up from there.
  useImperativeHandle(ref, () => ({ close: () => flushSync(() => setOpen(false)) }), []);

  function toggle() {
    // Closes the on-screen keyboard, which would otherwise leave the problem almost no room.
    const active = document.activeElement;
    if (active instanceof HTMLTextAreaElement && window.matchMedia("(pointer: coarse)").matches) active.blur();
    setOpen((v) => !v);
  }

  return (
    <section
      className="apollo-problem"
      aria-label="Problem"
      data-open={open}
      onKeyDown={(e) => {
        if (e.key !== "Escape" || !open) return;
        setOpen(false);
        barRef.current?.focus();
      }}
    >
      <button
        ref={barRef}
        type="button"
        className="apollo-problem__bar"
        aria-expanded={open}
        aria-controls={bodyId}
        aria-label={open ? "Hide problem" : "Show full problem"}
        onClick={toggle}
      >
        <span className="t-label">Problem</span>
        <span className="apollo-problem__peek">
          {problem && <MathMarkdown kind="authored">{problem.problem_text.split("\n")[0]}</MathMarkdown>}
        </span>
        <Plus size={16} aria-hidden="true" className="disclosure__mark" />
      </button>
      <div id={bodyId} className="apollo-problem__scroll">
        <h2 className="apollo-problem__label t-label">Problem</h2>
        <div className="apollo-problem__text">
          {problem ? (
            problemBlocks(problem.problem_text).map((block, i) => <Block key={i} block={block} />)
          ) : (
            <p className="t-small">No problem loaded yet.</p>
          )}
        </div>
      </div>
      <div id={PROBLEM_ASIDE_ID} className="apollo-problem__aside" />
    </section>
  );
}

function Block({ block }: { block: ProblemBlock }) {
  if (block.kind === "text") {
    if (!hasMarkdown(block.text)) return <MathMarkdown kind="authored">{block.text}</MathMarkdown>;
    return (
      <MathMarkdown kind="model" cite={false} notes={false}>
        {upgradeAuthored(block.text)}
      </MathMarkdown>
    );
  }
  const cell = (text: string) => <MathMarkdown kind="authored">{text}</MathMarkdown>;
  return (
    <div className="prose">
      <div className="prose-table" role="region" tabIndex={0} aria-label="Table">
        <table>
          <thead>
            <tr>
              {block.head.map((text, i) => (
                <th key={i} align={block.align[i]}>{cell(text)}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {block.rows.map((row, i) => (
              <tr key={i}>
                {row.map((text, j) => (
                  <td key={j} align={block.align[j]}>{cell(text)}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
