"use client";

import { forwardRef, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";

import MathMarkdown from "@/components/MathMarkdown";
import { Meter } from "@/components/ui/Meter";
import type { ApolloSessionState } from "@/lib/apollo/api";
import { focusHeading } from "@/lib/focusHeading";
import { pickerHref } from "@/lib/apollo/pickerLink";
import { STAGE_NAMES, type StageRecap } from "@/lib/apollo/stages";

const OUTCOMES: Record<StageRecap["steps"][number]["outcome"], string> = {
  own: "Done on your own",
  hint: "Done with a hint",
  shown: "Shown",
};

interface Props {
  recap: StageRecap;
  state: ApolloSessionState;
  onBackToProblems: () => void;
}

/** The end of a practice attempt: what happened, the XP and where to go next. No grade. */
const ApolloRecapPanel = forwardRef<HTMLElement, Props>(function ApolloRecapPanel(
  { recap, state, onBackToProblems },
  ref,
) {
  const router = useRouter();
  const { next, progress } = recap;
  // The composer leaves as the recap arrives, which would drop keyboard focus to the page.
  const titleRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (titleRef.current) focusHeading(titleRef.current);
  }, []);
  return (
    <section ref={ref} className="apollo-recap" aria-labelledby="apollo-recap-title">
      <h2 ref={titleRef} id="apollo-recap-title" tabIndex={-1} className="t-h2">
        {STAGE_NAMES[recap.stage]} finished
      </h2>
      {recap.started_stage !== recap.stage && (
        <p>
          You started at {STAGE_NAMES[recap.started_stage]} and finished at {STAGE_NAMES[recap.stage]}, so it counts as{" "}
          {STAGE_NAMES[recap.stage]}.
        </p>
      )}

      <ol className="apollo-recap__steps">
        {recap.steps.map((step) => (
          <li key={step.index}>
            <span>
              {step.index}. {step.name}
            </span>
            <span className="t-small">{OUTCOMES[step.outcome]}</span>
          </li>
        ))}
      </ol>

      {recap.mistakes.length > 0 && (
        <div>
          <h3 className="t-label">Mistakes to watch</h3>
          <ul className="apollo-recap__mistakes">
            {recap.mistakes.map((mistake, i) => (
              // Two steps can share a usual mistake, so the text is not a key.
              <li key={i}>
                <MathMarkdown kind="inline">{mistake}</MathMarkdown>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="apollo-recap__xp">
        <p>
          <strong>+{recap.xp_earned} XP</strong>
          {progress && ` · ${progress.title_after}`}
        </p>
        {recap.repeat && (
          <p className="t-small">You had finished this problem at this stage before, so it earned less.</p>
        )}
        {progress && (
          <>
            <Meter value={progress.level_progress_pct} label="Progress to the next title" />
            <p className="t-small">
              {progress.xp_to_next_level === null
                ? "Highest title reached"
                : `${progress.xp_to_next_level.toLocaleString()} XP to the next title`}
            </p>
          </>
        )}
      </div>

      <p>{next.reason}</p>
      {!next.ready && <p className="t-small">{next.not_ready_reason}</p>}
      <div className="apollo-recap__actions">
        {next.ready && (
          <button
            type="button"
            className="btn btn--sm"
            onClick={() =>
              router.push(
                pickerHref({
                  classId: state.search_space_id,
                  conceptId: state.concept_id,
                  stage: next.stage,
                  difficulty: state.problem?.difficulty,
                }),
              )
            }
          >
            Choose {next.stage === 5 ? "an" : "a"} {STAGE_NAMES[next.stage]} problem
          </button>
        )}
        <button type="button" className="link link--ui" onClick={onBackToProblems}>
          Back to problems
        </button>
      </div>
    </section>
  );
});

export default ApolloRecapPanel;
