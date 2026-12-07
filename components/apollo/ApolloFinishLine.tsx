"use client";

import { useState } from "react";

import ApolloCoverageMeter from "./ApolloCoverageMeter";
import type { GradedCoverage } from "./ApolloChat";

export const COVERAGE_LIST_ID = "coverage-list";

/**
 * The finish line under the composer (DESIGN.md 4.6.3 item 4): ONE row, with
 * "I'm done teaching →" on the right. Its left slot holds the one-line
 * explanation until a coverage snapshot arrives, then the coverage meter (the
 * explanation stays as the button's screen-reader description). The checklist
 * panel above the row is the portal target for the covered-topics list. With
 * no coverage snapshot (older backend) there is no meter, so the checklist
 * simply stays open.
 */
const NOTE = "Apollo will try to solve the problem using only what you taught it.";

export default function ApolloFinishLine({
  coverage,
  doneDisabled,
  grading,
  onDone,
}: {
  coverage: GradedCoverage | null;
  doneDisabled: boolean;
  grading: boolean;
  onDone: () => void;
}) {
  const [listOpen, setListOpen] = useState(false);
  const open = coverage ? listOpen : true;
  return (
    <div className="apollo-finish">
      <div className="apollo-checklist" data-open={open} inert={!open || undefined}>
        <div>
          <div id={COVERAGE_LIST_ID} />
        </div>
      </div>
      <div className="apollo-finish__row">
        {coverage ? (
          <ApolloCoverageMeter
            coverage={coverage}
            listOpen={listOpen}
            onToggleList={() => setListOpen((v) => !v)}
            listId={COVERAGE_LIST_ID}
          />
        ) : (
          <p id="apollo-finish-note" className="t-small apollo-finish__note">
            {NOTE}
          </p>
        )}
        <button
          type="button"
          className="link link--chrome apollo-finish__done"
          onClick={onDone}
          disabled={doneDisabled}
          aria-describedby="apollo-finish-note"
        >
          {/* Keyed on the grade signal (`showGradingPanel`), NOT `busy`: busy
              is also raised by "Start over" and is not raised by an auto-done.
              No spinner: the dock's grading wait is the progress display. */}
          {grading ? "Grading your teaching…" : "I'm done teaching →"}
        </button>
      </div>
      {coverage && (
        <p id="apollo-finish-note" className="sr-only">
          {NOTE}
        </p>
      )}
    </div>
  );
}
