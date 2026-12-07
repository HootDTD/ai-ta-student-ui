"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Plus } from "lucide-react";

import type { ApolloProblem } from "@/lib/apollo/api";
import MathMarkdown from "@/components/MathMarkdown";

interface Props {
  problem: ApolloProblem | null;
  // Additive: once the first turn exists the band collapses to a two-line
  // clamp (DESIGN.md 4.6.1). Omitted ⇒ always expanded.
  collapsed?: boolean;
}

/**
 * The full-bleed problem band between the top bar and the scroller. It is a
 * grid row of the shell, never inside the scroller, so it never scrolls away.
 */
export default function ApolloProblemPanel({ problem, collapsed = false }: Props) {
  const [open, setOpen] = useState(false);
  const bodyId = useId();
  // Natural height of the statement, fed to CSS so the collapse to two lines
  // is a clipped max-height fold from the real height (line-clamp would snap).
  const innerRef = useRef<HTMLDivElement>(null);
  const [fullPx, setFullPx] = useState<number | null>(null);
  useEffect(() => {
    const el = innerRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setFullPx(Math.ceil(el.offsetHeight)));
    ro.observe(el);
    return () => ro.disconnect();
  }, [problem]);
  if (!problem) {
    return (
      <section className="band apollo-problem" data-collapsed="false">
        <div className="folio">
          <div className="row">
            <div className="row__label t-label">Problem</div>
            <div className="row__body">
              <p className="t-small">No problem loaded yet.</p>
            </div>
          </div>
        </div>
      </section>
    );
  }
  const clamped = collapsed && !open;
  return (
    <section
      className="band apollo-problem"
      data-collapsed={collapsed ? "true" : "false"}
      data-open={collapsed && open ? "true" : undefined}
    >
      <div className="folio">
        <div className="row">
          <div className="row__label t-label">Problem</div>
          <div className="row__body apollo-problem__body">
            <div id={bodyId} className="apollo-problem__text t-lead t-lead--ink" data-clamped={clamped}
              style={fullPx == null ? undefined : ({ "--problem-full": `${fullPx}px` } as React.CSSProperties)}
            >
              <div ref={innerRef}>
                <MathMarkdown kind="authored">{problem.problem_text}</MathMarkdown>
              </div>
            </div>
            {collapsed && (
              <button
                type="button"
                className="icon-btn icon-btn--sm apollo-problem__toggle"
                aria-expanded={open}
                aria-controls={bodyId}
                aria-label={open ? "Show less of the problem" : "Show full problem"}
                onClick={() => setOpen((v) => !v)}
              >
                <Plus size={16} aria-hidden="true" className="disclosure__mark" />
              </button>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
