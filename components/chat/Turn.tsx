"use client";
import { forwardRef } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { DUR, EASE } from "@/lib/motion";

export interface TurnProps {
  /** data-speaker treatment: student | hoot | apollo | hoot-aside */
  speaker: "student" | "hoot" | "apollo" | "hoot-aside";
  label: string;
  /** Additive (Apollo): a second label line, e.g. "from the course materials". */
  sublabel?: string;
  /** Optional owl (or other margin mark) placed in the label cell. */
  owl?: React.ReactNode;
  busy?: boolean;
  inScope?: boolean;
  children: React.ReactNode;
}

/** One transcript row: hanging mono speaker label, body in the measure. Key it by a stable message id. */
export const Turn = forwardRef<HTMLDivElement, TurnProps>(function Turn({ speaker, label, sublabel, owl, busy, inScope, children }, ref) {
  // MotionConfig's reduced mode keeps fades, the entrance offset and one frame at the old place, so a row turns them off itself.
  const reduced = useReducedMotion();
  return <motion.div ref={ref} layout={reduced ? false : "position"} className={`row turn${speaker === "student" ? " band" : ""}`}
    data-speaker={speaker} data-in-scope={inScope === false ? "false" : undefined}
    initial={reduced ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, transition: { duration: reduced ? 0 : DUR.swap } }}
    transition={{ duration: DUR.roll, ease: EASE.out }}>
    <div className="row__label"><span className="row__name">{label}</span>{sublabel && <span className="row__sublabel">{sublabel}</span>}{owl}</div>
    <div className="row__body" aria-busy={busy || undefined}>{children}</div>
  </motion.div>;
});
