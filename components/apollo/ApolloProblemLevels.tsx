"use client";

// The problem list of a course with stages: each problem says what was done on it, starts the suggested level, and
// opens to start any level. Also the two parts it shares with the list without stages.

import { useId, useState } from "react";
import Link from "next/link";

import MathMarkdown from "@/components/MathMarkdown";
import { ConfirmInline } from "@/components/ui/ConfirmInline";
import type { ApolloProblemSummary } from "@/lib/apollo/api";
import { bandColorKey, type ProficiencyBand } from "@/lib/apollo/bands";
import type { ProblemRow } from "@/lib/apollo/problemLevels";
import { STAGE_DESCRIPTIONS, STAGE_NAMES, type ApolloStage } from "@/lib/apollo/stages";

// Decides whether the "Show full problem" toggle exists. The clamp itself is
// CSS (2 lines), never a string slice.
export const PREVIEW_CHARS = 180;

export function MoreButton({ open, controls, onToggle }: { open: boolean; controls: string; onToggle: () => void }) {
  const label = open ? "Show less" : "Show full problem";
  return (
    <button
      type="button"
      className="icon-btn icon-btn--sm apollo-browse__more"
      aria-expanded={open}
      aria-controls={controls}
      aria-label={label}
      title={label}
      onClick={onToggle}
    >
      <span className="disclosure__mark" aria-hidden="true">+</span>
    </button>
  );
}

export function FeedbackPanel({ id, band, feedback }: { id: string; band: ProficiencyBand | null; feedback: string }) {
  return (
    <div id={id} className="apollo-browse__feedback" data-grade={band ? bandColorKey(band) : undefined}>
      <span className="t-label">Your feedback</span>
      <div className="apollo-browse__feedback-body">
        <MathMarkdown kind="model">{feedback}</MathMarkdown>
      </div>
    </div>
  );
}

/** The button a start was asked from: the row's main one, or a level's. */
type Asked = { problemId: string; stage: ApolloStage; at: "head" | ApolloStage };
const keyOf = (problemId: string, at: Asked["at"]) => `${problemId}:${at}`;

interface Props {
  rows: ProblemRow<ApolloProblemSummary>[];
  classId: number;
  /** The student's open session, on this list or not: a start asks before ending it. */
  resumeId?: number;
  busy: boolean;
  onStart: (problemId: string, stage: ApolloStage) => void;
  onContinue: (sessionId: number) => void;
}

export default function ApolloProblemLevels({ rows, classId, resumeId, busy, onStart, onContinue }: Props) {
  const id = useId();
  const [expanded, setExpanded] = useState<string | null>(null);
  const [longOpen, setLongOpen] = useState<Set<string>>(() => new Set());
  const [feedbackOpen, setFeedbackOpen] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<Asked | null>(null);
  const [pressed, setPressed] = useState<string | null>(null);

  const start = ({ problemId, stage, at }: Asked) => {
    setPressed(keyOf(problemId, at));
    onStart(problemId, stage);
  };
  const ask = (asked: Asked) => (resumeId ? setConfirm(asked) : start(asked));
  const starting = (problemId: string, at: Asked["at"]) => busy && pressed === keyOf(problemId, at);
  const confirmAt = (problemId: string, at: Asked["at"]) =>
    confirm?.problemId === problemId && confirm.at === at && (
      <ConfirmInline
        question="Starting a new problem ends the one you have open."
        confirmLabel="Start new"
        cancelLabel="Keep it"
        onConfirm={() => {
          setConfirm(null);
          start(confirm);
        }}
        onCancel={() => setConfirm(null)}
      />
    );

  return (
    <ol className="apollo-levels" aria-label="Problems">
      {rows.map(({ problem, open, status, primary, levels }) => {
        const code = problem.id;
        const textId = `${id}-${code}`;
        const linesId = `${textId}-levels`;
        const isLong = problem.problem_text.length > PREVIEW_CHARS;
        const full = longOpen.has(code);
        const shown = expanded === code;
        return (
          <li key={code} className="apollo-levels__row" data-open={open || undefined}>
            <div className="apollo-levels__head">
              <div className="apollo-levels__main">
                <div className="apollo-levels__statement">
                  <div id={textId} className="apollo-browse__text" data-clamped={isLong && !full ? "true" : undefined}>
                    <MathMarkdown kind="authored">{problem.problem_text}</MathMarkdown>
                  </div>
                  {isLong && (
                    <MoreButton
                      open={full}
                      controls={textId}
                      onToggle={() =>
                        setLongOpen((current) => {
                          const next = new Set(current);
                          if (!next.delete(code)) next.add(code);
                          return next;
                        })
                      }
                    />
                  )}
                </div>
                <p className="t-small apollo-levels__status" data-fresh={status === "Not started" || undefined}>
                  {status}
                </p>
              </div>
              <div className="apollo-levels__actions">
                <button
                  type="button"
                  className="link link--ui"
                  aria-expanded={shown}
                  aria-controls={linesId}
                  aria-describedby={textId}
                  onClick={() => {
                    setExpanded(shown ? null : code);
                    // A question under a level line would be hidden with it.
                    if (confirm && confirm.at !== "head") setConfirm(null);
                  }}
                >
                  {shown ? "Hide levels" : "All levels"}
                </button>
                <button
                  type="button"
                  className="btn btn--sm"
                  disabled={busy}
                  aria-busy={starting(code, "head") || undefined}
                  aria-describedby={textId}
                  onClick={() =>
                    primary.resumes ? onContinue(resumeId!) : ask({ problemId: code, stage: primary.stage, at: "head" })
                  }
                >
                  {starting(code, "head") ? "Starting…" : primary.label}
                </button>
              </div>
            </div>
            {confirmAt(code, "head")}
            <ul id={linesId} className="apollo-levels__lines" hidden={!shown}>
              {levels.map(({ stage, state, action, view }) => {
                const name = STAGE_NAMES[stage];
                const panelId = `${linesId}-${stage}`;
                const reading = feedbackOpen === panelId;
                return (
                  <li key={stage} className="apollo-levels__line">
                    <span className="apollo-levels__name">{name}</span>
                    <span className="t-small apollo-levels__about">{STAGE_DESCRIPTIONS[stage]}</span>
                    <span className="apollo-levels__controls">
                      {state && <span className="t-small apollo-levels__state">{state}</span>}
                      {view?.kind === "link" && (
                        <Link
                          className="link link--ui"
                          href={`/apollo?session=${view.sessionId}&class=${classId}`}
                          aria-describedby={textId}
                        >
                          {view.label}
                          <span className="sr-only"> at {name}</span>
                        </Link>
                      )}
                      {view?.kind === "feedback" && (
                        <button
                          type="button"
                          className="link link--ui"
                          aria-expanded={reading}
                          aria-controls={panelId}
                          aria-describedby={textId}
                          onClick={() => setFeedbackOpen(reading ? null : panelId)}
                        >
                          {view.label}
                          <span className="sr-only"> at {name}</span>
                        </button>
                      )}
                      <button
                        type="button"
                        className="btn btn--sm apollo-levels__do"
                        disabled={busy}
                        aria-busy={starting(code, stage) || undefined}
                        aria-describedby={textId}
                        onClick={() =>
                          action === "Continue" ? onContinue(resumeId!) : ask({ problemId: code, stage, at: stage })
                        }
                      >
                        {starting(code, stage) ? "Starting…" : action}
                        <span className="sr-only"> {name}</span>
                      </button>
                    </span>
                    {confirmAt(code, stage)}
                    {view?.kind === "feedback" && reading && (
                      <FeedbackPanel id={panelId} band={view.band} feedback={view.feedback} />
                    )}
                  </li>
                );
              })}
            </ul>
          </li>
        );
      })}
    </ol>
  );
}
