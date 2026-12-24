"use client";

import { useEffect, useState } from "react";

import { WaitLine } from "@/components/wait/WaitLine";

/**
 * Staged progress for the Done -> grade wait (study-prep design spec B.2).
 *
 * `POST /done` blocks for 6-20s in production (measured: p50 ~8s, a heavy
 * tail past 20s). Until now the only feedback was a spinner on the Done
 * button, which after ~8s reads as a hang and invites a reload mid-grade.
 *
 * The schedule below is CLIENT-side and purely descriptive: it names what the
 * backend is doing at roughly that point in the call. It deliberately does
 * NOT model completion — the last stage is terminal and holds for as long as
 * the request takes, so the UI can never claim the grade is finished before
 * the response actually lands. The reveal is the parent swapping this whole
 * surface for the report; nothing here decides when that happens.
 */

export interface GradingStage {
  /** Stable key + CSS hook. */
  id: string;
  /** Student-facing copy. Present-progressive; never a completion claim. */
  label: string;
  /** Elapsed ms at which this stage becomes the active one. */
  atMs: number;
}

export const GRADING_STAGES: readonly GradingStage[] = [
  { id: "read", label: "Reading your explanation…", atMs: 0 },
  { id: "understand", label: "Checking what Apollo understood…", atMs: 2500 },
  { id: "score", label: "Scoring each topic…", atMs: 6500 },
  // Terminal: holds until the response arrives, however long that is.
  { id: "write", label: "Writing your feedback…", atMs: 12000 },
];

export const EXAM_GRADING_STAGES: readonly GradingStage[] = GRADING_STAGES.map((s) =>
  s.id === "understand" ? { ...s, label: "Checking each idea…" } : s,
);

/**
 * The panel stays hidden for this long after the click. A fast (<2s) grade
 * therefore never flashes a stage sequence — under ~0.6s the student sees
 * only the Done button's spinner, exactly the pre-existing behavior — and a
 * grade that returns in 1s shows one honest stage rather than a strobe.
 */
export const GRADING_PANEL_DELAY_MS = 600;

/**
 * Trail word per stage (DESIGN.md 6.3). Present participles only: "Reading",
 * never "Read", so an earlier word can never read as "done". Only reached
 * stages are shown, so the trail never implies how many are left.
 */
const GRADING_TRAIL: Record<string, string> = {
  read: "Reading",
  understand: "Checking",
  score: "Scoring",
  write: "Writing",
};

/**
 * Mount only while grading is in flight (the parent gates on its own
 * `grading` state) — mount/unmount IS the start/stop, so there is no stale
 * timer and no stage carried into the next attempt.
 */
export default function ApolloGradingProgress({
  stages = GRADING_STAGES,
}: {
  /** Wording only. Pass a module constant: a new array restarts the schedule. */
  stages?: readonly GradingStage[];
}) {
  // -1 = inside the grace delay: no visible panel yet (the live region below
  // is already mounted, but it is empty and 1x1-clipped).
  const [stage, setStage] = useState(-1);

  useEffect(() => {
    const timers = stages.map((s, i) =>
      setTimeout(() => setStage(i), Math.max(s.atMs, GRADING_PANEL_DELAY_MS)),
    );
    return () => timers.forEach(clearTimeout);
  }, [stages]);

  const active = stage < 0 ? null : stages[stage];

  return (
    <>
      {/*
        The live region IS the label and contains nothing else, for two
        reasons that both bite if you merge it back into the panel:

        1. `role="status"` implies `aria-atomic="true"`, so a screen reader
           re-reads the ENTIRE region on every mutation. With the eyebrow and
           the "Usually 10-20 seconds" note inside, each of the three stage
           advances would re-announce the whole box. Keeping the region down
           to one line is what makes an advance announce one line.
        2. It mounts at t=0 empty and is only ever MUTATED. A live region that
           is inserted already populated is skipped by most screen readers, so
           mounting it together with the panel at the 600ms mark would have
           silently dropped the first stage.

        It is `position: absolute` and clipped, so sitting outside the panel
        costs no layout in the composer's grid.
      */}
      <p className="apollo-grading__live sr-only" role="status" aria-live="polite">
        {active ? active.label : ""}
      </p>
      {/*
        `data-stage` below styles nothing — it is deliberately kept as the
        QA/automation hook. This repo has no test runner, the stage list is
        aria-hidden, and the schedule is verified by stopwatch, so it is the
        only stable programmatic handle on "which stage is active now". Keep
        it in sync with GRADING_STAGES[].id; don't drop it as dead markup.
      */}
      {active && (
        // Root is `div.row.wait.apollo-grading` (WaitLine). The sentence line
        // and the trail are aria-hidden inside WaitLine; `externalStatus`
        // keeps WaitLine from adding a second live region, because the one
        // above is the only announcer. No checkmark, count, percentage or
        // bar anywhere: the owl's wing cycle is the only continuous motion.
        <WaitLine
          className="apollo-grading"
          stage={active.id}
          label="Grading in progress"
          text={active.label}
          stages={stages.slice(0, stage + 1).map((s) => GRADING_TRAIL[s.id] ?? s.label)}
          note="Usually 10–20 seconds. Your report opens on its own — no need to refresh."
          externalStatus
        />
      )}
    </>
  );
}
