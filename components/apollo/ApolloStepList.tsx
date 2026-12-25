"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Plus } from "lucide-react";

import type { stepList } from "@/lib/apollo/tutorHelp";
import { useElementById } from "./ApolloCoverageCelebrations";
import { PROBLEM_ASIDE_ID } from "./ApolloProblemPanel";

interface Props {
  steps: ReturnType<typeof stepList>;
  /** Every step of the problem is listed, so the narrow line can say how many there are. */
  complete: boolean;
  /** The hint budget, shown beside the title and on the line. */
  hints: string | null;
}

/** The steps reached: under the problem on a wide screen, one line over the transcript on a narrow one. */
export default function ApolloStepList({ steps, complete, hints }: Props) {
  const aside = useElementById(PROBLEM_ASIDE_ID);
  const [open, setOpen] = useState(false);
  const current = steps.rows.find((s) => s.status === "current") ?? steps.rows.at(-1);
  // Coached names no step until one is closed, but has its budget from the start.
  if (!current && !hints) return null;
  return (
    <>
      {aside &&
        createPortal(
          <>
            <div className="apollo-steps__head">
              {current && <span className="t-label">{steps.title}</span>}
              {hints && <span className="t-label">{hints}</span>}
            </div>
            <Rows steps={steps} />
          </>,
          aside,
        )}
      <div className="apollo-stepline">
        {current && (
          <button type="button" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
            <span className="apollo-stepline__step">
              {current.index}. {current.name}
            </span>
            {complete && <span className="t-label">of {steps.rows.length}</span>}
            <span className="t-label">{current.word}</span>
            {current.tries && <span className="t-label">{current.tries}</span>}
            <Plus size={16} aria-hidden="true" className="disclosure__mark" />
          </button>
        )}
        {hints && <p className="t-label">{hints}</p>}
        {open && <Rows steps={steps} />}
      </div>
    </>
  );
}

function Rows({ steps }: Pick<Props, "steps">) {
  const ref = useRef<HTMLOListElement | null>(null);
  // The list scrolls inside itself, so a later current step can sit below its cap, also after a resize.
  const current = steps.rows.find((s) => s.status === "current")?.index;
  useEffect(() => {
    const list = ref.current;
    if (!list) return;
    // Also reports once on observe.
    const observer = new ResizeObserver(() => {
      const row = list.querySelector<HTMLElement>("[aria-current]");
      if (!row) return;
      // In a short window the list gives its room to the statement, but never less than the whole current step.
      const box = list.parentElement!;
      box.style.setProperty("--current-step-fits", `${box.offsetHeight - list.clientHeight + row.offsetHeight}px`);
      list.scrollTop = row.offsetTop - (list.clientHeight - row.offsetHeight) / 2;
    });
    observer.observe(list);
    return () => observer.disconnect();
  }, [current]);
  return (
    <ol ref={ref} className="apollo-tutor-steps" aria-label={steps.title}>
      {steps.rows.map((s) => (
        <li key={s.index} aria-current={s.status === "current" ? "step" : undefined}>
          <span>
            {s.index}. {s.name}
          </span>
          <span className="t-label">{s.word}</span>
          {s.tries && <span className="t-label">{s.tries}</span>}
        </li>
      ))}
    </ol>
  );
}
