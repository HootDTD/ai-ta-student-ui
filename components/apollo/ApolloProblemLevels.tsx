"use client";

// The problem list of a course with stages: each problem says what was done on it, starts the suggested level, and
// opens to start any level. Also the two parts it shares with the list without stages.

import { useId, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, ChevronDown } from "lucide-react";

import MathMarkdown from "@/components/MathMarkdown";
import { ConfirmInline } from "@/components/ui/ConfirmInline";
import type { ApolloProblemSummary } from "@/lib/apollo/api";
import { bandColorKey, type ProficiencyBand } from "@/lib/apollo/bands";
import type { ProblemRow } from "@/lib/apollo/problemLevels";
import { STAGE_DESCRIPTIONS, STAGE_NAMES, type ApolloStage } from "@/lib/apollo/stages";

// A statement longer than this is cut to two lines: until its row is opened, or in the list without levels
// until its "Show full problem" button is pressed. The clamp itself is CSS, never a string slice.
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
      <ChevronDown size={16} aria-hidden="true" className="disclosure__mark" />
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
  const [full, setFull] = useState<string | null>(null);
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
      {rows.map(({ problem, open, progress, attempts, primary, note, levels, missing }) => {
        const code = problem.id;
        const textId = `${id}-${code}`;
        const linesId = `${textId}-levels`;
        const panelId = `${textId}-feedback`;
        const isLong = problem.problem_text.length > PREVIEW_CHARS;
        const shown = expanded === code;
        const whole = shown || full === code;
        const read = attempts.find((a) => a.view?.kind === "feedback" && feedbackOpen === `${code}:${a.stage}`);
        return (
          <li key={code} className="apollo-levels__row" data-open={open || undefined}>
            <div className="apollo-levels__head">
              <div className="apollo-levels__main">
                {/* A long statement is cut to two lines until it is asked for, or the row is opened. */}
                <div id={textId} className="apollo-browse__text" data-clamped={isLong && !whole ? "true" : undefined}>
                  <MathMarkdown kind="authored">{problem.problem_text}</MathMarkdown>
                </div>
                {isLong && !shown && (
                  <button
                    type="button"
                    className="apollo-levels__toggle apollo-levels__more"
                    aria-expanded={whole}
                    aria-controls={textId}
                    onClick={() => setFull(whole ? null : code)}
                  >
                    {whole ? "Show less" : "Show full problem"}
                    <ChevronDown size={14} aria-hidden="true" />
                  </button>
                )}
                <div className="t-small apollo-levels__status">
                  {progress && <span className="apollo-levels__progress">{progress}</span>}
                  {!progress && !attempts.length && <span className="apollo-levels__fresh">Not started</span>}
                  {attempts.length > 0 && (
                    <>
                      <span className="apollo-levels__fresh">Already attempted:</span>
                      <ul className="apollo-levels__attempts" aria-label="Already attempted">
                        {attempts.map(({ stage, label, band, view }) => {
                          const grade = band ? bandColorKey(band) : undefined;
                          const reading = feedbackOpen === `${code}:${stage}`;
                          return (
                            <li key={stage}>
                              {view?.kind === "feedback" ? (
                                <button
                                  type="button"
                                  className="chip apollo-levels__chip"
                                  data-grade={grade}
                                  aria-expanded={reading}
                                  aria-controls={panelId}
                                  aria-describedby={textId}
                                  onClick={() => setFeedbackOpen(reading ? null : `${code}:${stage}`)}
                                >
                                  {label}
                                  <span className="sr-only">. {view.label}</span>
                                  <ChevronDown size={12} aria-hidden="true" />
                                </button>
                              ) : view ? (
                                <Link
                                  className="chip apollo-levels__chip"
                                  data-grade={grade}
                                  href={`/apollo?session=${view.sessionId}&class=${classId}`}
                                  aria-describedby={textId}
                                >
                                  {label}
                                  <span className="sr-only">. {view.label}</span>
                                  <ArrowUpRight size={12} aria-hidden="true" />
                                </Link>
                              ) : (
                                <span className="chip" data-grade={grade}>{label}</span>
                              )}
                            </li>
                          );
                        })}
                      </ul>
                    </>
                  )}
                </div>
                {note && <p className="t-small apollo-levels__note">{note}</p>}
              </div>
              <div className="apollo-levels__actions">
                <button
                  type="button"
                  className="apollo-levels__toggle"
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
                  <ChevronDown size={14} aria-hidden="true" />
                </button>
                {/* Only the open problem's button is solid: it is the one thing already under way. */}
                <button
                  type="button"
                  className={primary.resumes ? "btn btn--sm" : "btn btn--sm apollo-levels__do"}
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
            {read?.view?.kind === "feedback" && (
              <FeedbackPanel id={panelId} band={read.view.band} feedback={read.view.feedback} />
            )}
            <div id={linesId} hidden={!shown}>
              <ul className="apollo-levels__lines" aria-label="Levels">
                {levels.map(({ stage, state, action }) => {
                  const name = STAGE_NAMES[stage];
                  return (
                    <li key={stage} className="apollo-levels__line">
                      <span className="apollo-levels__name">{name}</span>
                      <span className="t-small apollo-levels__about">{STAGE_DESCRIPTIONS[stage]}</span>
                      <span className="apollo-levels__controls">
                        {state && <span className="t-small apollo-levels__state">{state}</span>}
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
                    </li>
                  );
                })}
              </ul>
              {missing && <p className="t-small apollo-levels__missing">{missing}</p>}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
