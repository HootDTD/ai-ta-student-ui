"use client";

import { forwardRef, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";

import MathMarkdown from "@/components/MathMarkdown";
import { ConfirmInline } from "@/components/ui/ConfirmInline";
import { Meter } from "@/components/ui/Meter";
import { listProblems, type ApolloDifficulty, type ApolloSessionState } from "@/lib/apollo/api";
import { focusHeading } from "@/lib/focusHeading";
import { pickerHref } from "@/lib/apollo/pickerLink";
import { nextLevel, STAGE_NAMES, type ApolloStageViewProps, type StagePicker, type StageRecap } from "@/lib/apollo/stages";

const OUTCOMES: Record<StageRecap["steps"][number]["outcome"], string> = {
  own: "Done on your own",
  hint: "Done with a hint",
  shown: "Shown",
};

interface Props {
  recap: StageRecap;
  state: ApolloSessionState;
  startStage: ApolloStageViewProps["startStage"];
  busy: boolean;
  onBackToProblems: () => void;
}

/** The end of a practice attempt: what happened, the XP and where to go next. No grade. */
const ApolloRecapPanel = forwardRef<HTMLElement, Props>(function ApolloRecapPanel(
  { recap, state, startStage, busy, onBackToProblems },
  ref,
) {
  const router = useRouter();
  const { next, progress } = recap;
  // The composer leaves as the recap arrives, which would drop keyboard focus to the page.
  const titleRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (titleRef.current) focusHeading(titleRef.current);
  }, []);

  // What the problem list offers now. Read again after a start that failed, whose list was out of date.
  const [picker, setPicker] = useState<StagePicker | null>(null);
  const [confirming, setConfirming] = useState(false);
  const startRef = useRef<HTMLButtonElement>(null);
  const { search_space_id: classId, concept_id: conceptId } = state;
  const difficulty = state.problem?.difficulty as ApolloDifficulty | undefined;
  useEffect(() => {
    if (busy || conceptId == null || !difficulty) return;
    let cancelled = false;
    listProblems(classId, conceptId, difficulty)
      .then(({ stages }) => {
        if (!cancelled) setPicker(stages ?? null);
      })
      // Without the list there is no button to offer; the way back to it is still there.
      .catch(() => {
        if (!cancelled) setPicker(null);
      });
    return () => {
      cancelled = true;
    };
  }, [busy, classId, conceptId, difficulty]);
  const up = picker && nextLevel(picker, recap.stage);
  const start = () => up && void startStage(up.stage, up.problemId);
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
      {confirming && (
        <ConfirmInline
          question="Starting a new problem ends the one you have open."
          confirmLabel="Start new"
          cancelLabel="Keep it"
          onConfirm={() => {
            setConfirming(false);
            start();
          }}
          onCancel={() => setConfirming(false)}
          returnFocusRef={startRef}
        />
      )}
      <div className="apollo-recap__actions">
        {up && (
          <button
            ref={startRef}
            type="button"
            className="btn btn--sm"
            disabled={busy}
            onClick={() => (picker.resume ? setConfirming(true) : start())}
          >
            {busy ? "Starting…" : `Start ${STAGE_NAMES[up.stage]}`}
          </button>
        )}
        {next.ready && (
          <button
            type="button"
            className={up ? "link link--ui" : "btn btn--sm"}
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
