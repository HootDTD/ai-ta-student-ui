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
}

/** The steps reached: under the problem on a wide screen, one line over the transcript on a narrow one. */
export default function ApolloStepList({ steps, complete }: Props) {
  const aside = useElementById(PROBLEM_ASIDE_ID);
  const [open, setOpen] = useState(false);
  const current = steps.rows.find((s) => s.status === "current") ?? steps.rows.at(-1);
  if (!current) return null;
  return (
    <>
      {aside &&
        createPortal(
          <>
            <div className="apollo-steps__head">
              <span className="t-label">{steps.title}</span>
            </div>
            <Rows steps={steps} />
          </>,
          aside,
        )}
      <div className="apollo-stepline">
        <button type="button" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
          <span className="apollo-stepline__step">
            {current.index}. {current.name}
          </span>
          {complete && <span className="t-label">of {steps.rows.length}</span>}
          <span className="t-label">{current.word}</span>
          <Plus size={16} aria-hidden="true" className="disclosure__mark" />
        </button>
        {open && <Rows steps={steps} />}
      </div>
    </>
  );
}

function Rows({ steps }: Pick<Props, "steps">) {
  const ref = useRef<HTMLOListElement | null>(null);
  // The list scrolls inside itself, so a later current step can sit below its cap.
  const current = steps.rows.find((s) => s.status === "current")?.index;
  useEffect(() => {
    const list = ref.current;
    const row = list?.querySelector<HTMLElement>("[aria-current]");
    if (list && row) list.scrollTop = row.offsetTop - (list.clientHeight - row.offsetHeight) / 2;
  }, [current]);
  return (
    <ol ref={ref} className="apollo-tutor-steps" aria-label={steps.title}>
      {steps.rows.map((s) => (
        <li key={s.index} aria-current={s.status === "current" ? "step" : undefined}>
          <span>
            {s.index}. {s.name}
          </span>
          <span className="t-label">{s.word}</span>
        </li>
      ))}
    </ol>
  );
}
