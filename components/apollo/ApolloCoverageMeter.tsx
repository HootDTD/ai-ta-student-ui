"use client";

import { Plus } from "lucide-react";

import { Tally } from "@/components/ui/Tally";
import { coverageMeterLabel, type GradedCoverage } from "./ApolloChat";

/**
 * P2.2 coverage meter (DESIGN.md 4.6.4): one tally box per graded topic, the
 * existing label text, and the label line doubles as the disclosure that
 * opens the "Topics covered" checklist (`#coverage-list`, rendered by
 * ApolloFinishLine and filled by ApolloCoverageCelebrations' portal).
 * `role="progressbar"`, `aria-valuemin/max/now` and `aria-label="Topics
 * addressed"` come from <Tally>; `data-open` stays on the wrapper.
 */
export default function ApolloCoverageMeter({
  coverage,
  listOpen,
  onToggleList,
  listId,
}: {
  coverage: GradedCoverage;
  listOpen: boolean;
  onToggleList: () => void;
  listId: string;
}) {
  return (
    <div className="apollo-meter" data-open={coverage.open > 0}>
      <Tally addressed={coverage.total - coverage.open} total={coverage.total} />
      <button
        type="button"
        className="apollo-meter__label t-label"
        aria-expanded={listOpen}
        aria-controls={listId}
        onClick={onToggleList}
      >
        <span>{coverageMeterLabel(coverage)}</span>
        <Plus size={12} aria-hidden="true" className="disclosure__mark" />
      </button>
    </div>
  );
}
