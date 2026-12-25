"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";

import { RollingLine } from "@/components/wait/RollingLine";
import MathMarkdown from "@/components/MathMarkdown";
import { DUR, EASE } from "@/lib/motion";

export interface CoverageCelebration {
  eventId: number;
  displayName: string;
}

// Several topics covered in one settle roll through one at a time.
const ROLL_EACH_MS = 1200;

function subscribe(onChange: () => void) {
  const observer = new MutationObserver(onChange);
  observer.observe(document.body, { childList: true, subtree: true });
  return () => observer.disconnect();
}

// Portal targets come and go (the chat remounts per attempt, the report
// replaces the dock), so they are looked up as an external store.
export function useElementById(id: string): HTMLElement | null {
  return useSyncExternalStore(
    subscribe,
    () => document.getElementById(id),
    () => null,
  );
}

/**
 * Two coupled surfaces for a newly-covered reference topic (DESIGN.md 4.6.4,
 * 4.6.5), both portalled so this component can stay mounted where it is with
 * the same props:
 *  - `celebrating` — the transient one: the running head in the top bar rolls
 *    to "■ Topic covered — {name}" and rolls back when the parent removes the
 *    item (its CELEBRATION_MS timer). No toast, burst or check drawing.
 *  - `covered` — the persistent checklist in the dock (`#coverage-list`),
 *    one row per concept (deduped upstream), for the whole attempt.
 */
export default function ApolloCoverageCelebrations({
  celebrating,
  covered,
}: {
  celebrating: CoverageCelebration[];
  covered: CoverageCelebration[];
}) {
  const head = useElementById("running-head");
  const list = useElementById("coverage-list");
  const [index, setIndex] = useState(0);

  useEffect(() => {
    if (celebrating.length < 2) return;
    const t = setInterval(() => setIndex((i) => i + 1), ROLL_EACH_MS);
    return () => {
      clearInterval(t);
      setIndex(0);
    };
  }, [celebrating.length]);

  const current = celebrating.length
    ? celebrating[Math.min(index, celebrating.length - 1)]
    : null;

  return (
    <>
      {head &&
        createPortal(
          // data-active (not the pop's presence) hides the title, so the leaving pop can roll back down while
          // the title rolls back in: one reversible movement instead of the pop cutting out.
          <div className="apollo-coverage-pops" data-active={!!current} aria-live="polite" aria-atomic="false">
            <AnimatePresence initial={false}>
              {current && (
                <motion.span key="pop" className="apollo-coverage-pop"
                  exit={{ opacity: 0, y: "100%" }} transition={{ duration: DUR.roll, ease: EASE.out }}>
                  <span className="mark" aria-hidden="true" />
                  <RollingLine text={`Topic covered — ${current.displayName}`} />
                </motion.span>
              )}
            </AnimatePresence>
          </div>,
          head,
        )}
      {list &&
        covered.length > 0 &&
        createPortal(
          <div className="apollo-coverage-list">
            <span className="t-label">Topics covered</span>
            <ul className="apollo-coverage-list__items">
              <AnimatePresence initial={false}>
                {covered.map((item) => (
                  <motion.li
                    key={item.eventId}
                    className="apollo-coverage-list__item fold"
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: "auto" }}
                    transition={{ duration: DUR.fold, ease: EASE.out }}
                  >
                    <span className="mark" aria-hidden="true" />
                    <span><MathMarkdown kind="authored">{item.displayName}</MathMarkdown></span>
                  </motion.li>
                ))}
              </AnimatePresence>
            </ul>
          </div>,
          list,
        )}
    </>
  );
}
