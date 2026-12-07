"use client";

import { useState } from "react";
import MathMarkdown from "@/components/MathMarkdown";
import { CitationChip } from "@/components/CitationChip";
import type { CitationMeta } from "@/components/CitationChip";
import type {
  DoneResponse,
  TopicCredit,
  TopicFeedbackItem,
  TopicReviewPointer,
} from "@/lib/apollo/api";
import { bandColorKey, bandLabel, resolveBand } from "@/lib/apollo/bands";
import { Disclosure } from "@/components/ui/Disclosure";
import { Owl } from "@/components/owl/Owl";
import type { CSSProperties } from "react";

interface Props {
  report: DoneResponse;
  onRetry: () => void;
  onEnd: () => void;
  onNext: () => void;
  busy?: boolean;
}

// The word in the credit column, replacing the "72%" the column used to show
// (band-only ruling 2026-08-23: no numeric grade quantity on a student
// surface). It is not just cosmetic cover for the removed number — the glyph
// beside it is `aria-hidden`, so before this the percentage was the ONLY
// status signal a screen reader got from a summary row.
const STATUS_LABEL: Record<TopicCredit["status"], string> = {
  covered: "Covered",
  partial: "Partial",
  missing: "Missing",
  unprobed: "n/a",
};

// Resolves the quote to show for one topic's expanded row. Structured
// feedback (when present) already gated its own quote against the topic's
// evidence span — use it verbatim, including its `null`. Only when there is
// no feedback block at all (soft-failed LLM call, or a pre-PR#200 backend)
// do we fall back to the topic's own `evidence_span` so the row still shows
// what the student said.
function resolveQuote(
  topic: TopicCredit,
  feedbackItem: TopicFeedbackItem | undefined,
  hasFeedback: boolean,
): string | null {
  if (hasFeedback) return feedbackItem?.quote ?? null;
  return topic.evidence_span ?? null;
}

// INTERACTION3 review pointers render as the same citation chips the Hoot
// answering engine uses ("[YOUNG ET AL. 2020, P. 3]"). Labels arrive
// marker-shaped with the page usually already inside, so only append the
// page when the label doesn't carry it. doc_id is deliberately unused here;
// it's kept on the type for a future deep-link, not rendered in v1.
function reviewChipMeta(r: TopicReviewPointer): CitationMeta {
  const bare = r.label.replace(/^\[/, "").replace(/\]$/, "");
  const label =
    typeof r.page === "number" && !bare.includes(`p. ${r.page}`)
      ? `[${bare}, p. ${r.page}]`
      : `[${bare}]`;
  return {
    label,
    doc_type: "Course material",
    file: bare,
    page: r.page,
    // Source-link keys: upload_id when the backend stored the source PDF,
    // doc_id as the chip's fallback; either makes the chip clickable.
    upload_id: r.upload_id ?? null,
    doc_id: r.doc_id,
  };
}

// Staged reveal (DESIGN.md 6.3 steps 3–8). Pure CSS: every step is a
// `fadein` / `roll-in` / underline keyframe with `animation-fill-mode: both`
// and a delay, so the final state is the natural one. Under reduced motion the
// global rule in base.css zeroes delays and durations, so nothing is hidden.
// Rows 1..8 stagger 40ms; any beyond the eighth arrive with the eighth.
const ROW_STAGGER_CAP = 7;
function rowStyle(i: number): CSSProperties {
  return { "--i": Math.min(i, ROW_STAGGER_CAP) } as CSSProperties;
}

const UNPROBED_TITLE =
  "Apollo never asked about this topic — it isn't counted in your grade.";

function TopicCard({
  topic,
  feedbackItem,
  hasFeedback,
  index,
}: {
  topic: TopicCredit;
  feedbackItem: TopicFeedbackItem | undefined;
  hasFeedback: boolean;
  index: number;
}) {
  const label = topic.display_name ?? topic.canonical_key;
  const unprobed = topic.status === "unprobed";
  // Drives the bar's fill only. The proportion is a qualitative reading of
  // the row; the number itself is never printed (see STATUS_LABEL), and the
  // bar is decorative (aria-hidden, no numeric ARIA).
  const fraction = unprobed ? 0 : Math.max(0, Math.min(1, topic.credit));
  // Network data: guard the nested array so a mid-deploy payload without
  // `misconceptions` degrades to "no findings" instead of a crash.
  const misconceptions = topic.misconceptions ?? [];
  const note = feedbackItem?.note;
  const quote = resolveQuote(topic, feedbackItem, hasFeedback);
  // D2 / P2.3: the reference statement for a topic that missed full credit.
  // The backend joins a node's fields with an em dash; a step whose label and action are the same sentence says it once.
  const referenceText = topic.reference_text ? [...new Set(topic.reference_text.split(" — "))].join(" — ") : null;
  // INTERACTION3 review pointers: where in the course materials to read up on
  // THIS topic. They live in the topic's own card, next to the note they
  // follow from, not in a separate list.
  const review = feedbackItem?.review ?? [];
  const hasBody =
    Boolean(note) ||
    Boolean(quote) ||
    Boolean(referenceText) ||
    unprobed ||
    misconceptions.length > 0 ||
    review.length > 0;

  return (
    <li
      className="apollo-report__card apollo-report__stage"
      data-status={topic.status}
      style={rowStyle(index)}
    >
      {/* The status WORD is the accessible carrier; mark and bar are aria-hidden. */}
      <div className="apollo-report__card-head">
        <span className="t-label apollo-report__status">
          <span className="mark" data-status={topic.status} aria-hidden="true" />
          <span className="apollo-report__status-word">
            {unprobed ? (
              <abbr title={UNPROBED_TITLE}>{STATUS_LABEL.unprobed}</abbr>
            ) : (
              STATUS_LABEL[topic.status]
            )}
          </span>
        </span>
        {!unprobed && (
          // Qualitative bar: aria-hidden, no numeric ARIA.
          <span className="apollo-report__bar">
            <span className="meter" aria-hidden="true">
              <span
                className="meter__fill"
                style={{ "--v": fraction } as CSSProperties}
              />
            </span>
          </span>
        )}
      </div>
      <h3 className="apollo-report__topic-name">
        <MathMarkdown kind="authored">{label}</MathMarkdown>
      </h3>
      {hasBody && (
        <div className="apollo-report__panel">
          {unprobed && (
            <p className="apollo-report__unprobed">
              Apollo never asked you about this one, so it isn&apos;t
              counted in your grade.
            </p>
          )}
          {note && (
            <div className="apollo-report__note">
              <MathMarkdown kind="inline">{note}</MathMarkdown>
            </div>
          )}
          {quote && (
            <div className="apollo-report__said">
              <span className="t-label">You said</span>
              <q className="apollo-report__quote">
                <MathMarkdown kind="plain">{quote}</MathMarkdown>
              </q>
            </div>
          )}
          {misconceptions.length > 0 && (
            <ul className="apollo-report__misconceptions">
              {misconceptions.map((m, i) => (
                <li
                  key={`${m.canonical_key}-${i}`}
                  className="apollo-report__misconception"
                  data-resolved={m.resolved ? "true" : "false"}
                >
                  {/* Was "−N pts" — a numeric grade quantity, so it is
                      gone (band-only ruling 2026-08-23). `dock_points`
                      still travels on the wire for logging. */}
                  <span className="t-label">
                    {m.resolved ? "corrected" : "not corrected"}
                  </span>
                  <span className="apollo-report__misconception-name">
                    {m.canonical_key.replace(/[_-]+/g, " ")}
                  </span>
                  {m.evidence_span && (
                    <q className="apollo-report__quote">
                      <MathMarkdown kind="plain">{m.evidence_span}</MathMarkdown>
                    </q>
                  )}
                </li>
              ))}
            </ul>
          )}
          {review.length > 0 && (
            <div className="sources apollo-report__review">
              <span className="t-label">Where to review</span>
              <ol>
                {review.map((r, ri) => (
                  <CitationChip
                    key={ri}
                    meta={reviewChipMeta(r)}
                  />
                ))}
              </ol>
            </div>
          )}
          {referenceText && (
            // D2 (2026-08-07): the ONE sanctioned reveal — the reference
            // statement for a topic that missed credit, collapsed by
            // default, and only after grading. Never the full solution.
            <div className="apollo-report__reference">
              <Disclosure
                summary={
                  <span className="t-ui">What full credit looks like</span>
                }
              >
                <div className="apollo-report__reference-body">
                  <MathMarkdown kind="authored">{referenceText}</MathMarkdown>
                </div>
              </Disclosure>
            </div>
          )}
        </div>
      )}
    </li>
  );
}

function TopicScorecard({
  topics,
  feedback,
}: {
  topics: TopicCredit[];
  feedback: DoneResponse["feedback"];
}) {
  const ordered = [...topics].sort((a, b) => b.weight - a.weight);
  const feedbackByKey = new Map(
    (feedback?.topic_feedback ?? []).map((item) => [item.canonical_key, item]),
  );

  return (
    <ol className="apollo-report__topics" aria-labelledby="apollo-report-topics">
      {ordered.map((topic, i) => (
        <TopicCard
          key={topic.canonical_key}
          topic={topic}
          feedbackItem={feedbackByKey.get(topic.canonical_key)}
          hasFeedback={feedback != null}
          index={i}
        />
      ))}
    </ol>
  );
}

type PendingAction = "next" | "retry" | "end" | null;

export default function ApolloReportPanel({
  report,
  onRetry,
  onEnd,
  onNext,
  busy,
}: Props) {
  const { rubric, diagnostic_narrative } = report;
  // Presentation only: remembers which action was clicked so it alone shows
  // its pending label while the parent's `busy` is set.
  const [pending, setPending] = useState<PendingAction>(null);
  const active = busy ? pending : null;

  // Study-prep spec §A.3 + the 2026-08-23 band-only ruling: the band IS the
  // grade a student sees — no letter, and no number beside it. `null` renders
  // nothing (no label word, no underline). `rubric.overall.score` is read only
  // to derive that band on a payload that predates the `band` field.
  const band = resolveBand(rubric.overall);
  // The family colour appears only as the 2px underline under the band word.
  const colorKey = band ? bandColorKey(band) : null;

  // Non-empty `topics` ⇒ scorecard rendering; absent/empty ⇒ band +
  // narrative rendering (older backend, or a soft-failed topic score).
  const topics = report.topics;
  const hasTopics = Array.isArray(topics) && topics.length > 0;
  const feedback = hasTopics ? report.feedback : undefined;
  const rowCount = hasTopics ? (topics as TopicCredit[]).length : 0;

  function act(kind: Exclude<PendingAction, null>, fn: () => void) {
    setPending(kind);
    fn();
  }

  const headline = hasTopics && feedback ? feedback.headline : null;
  const recap = hasTopics && feedback ? feedback.recap : [];
  // The summary row (verdict + session notes, next step) exists only with a
  // feedback block; without one the narrative stands in for it.
  const hasSummary = hasTopics && feedback != null;

  return (
    <section
      className="apollo-report"
      data-grade={colorKey ?? undefined}
      style={{ "--rows": Math.min(rowCount, ROW_STAGGER_CAP + 1) } as CSSProperties}
    >
      {/* Top strip: just the grade. The actions sit at its right end on wide
          pages (CSS grid areas), last on narrow ones. */}
      {band && (
        <header className="apollo-report__top">
          <span className="apollo-report__owl">
            <Owl pose="stand" size="sm" flight="report" />
          </span>
          <div className="apollo-report__head">
            <span className="t-label apollo-report__label">Teaching grade</span>
            <span className="apollo-report__band-wrap">
              <strong className="t-figure apollo-report__band">
                {bandLabel(band)}
              </strong>
            </span>
          </div>
        </header>
      )}

      {/* Summary row: what happened (the verdict, then the session notes that
          back it) beside what to do about it. */}
      {hasSummary && feedback && (
        <div className="apollo-report__summary">
          <div className="apollo-report__verdict">
            <div className="t-lead t-lead--ink apollo-report__headline">
              <MathMarkdown kind="inline">{headline ?? ""}</MathMarkdown>
            </div>
            {recap.length > 0 && (
              <ul className="t-small apollo-report__recap">
                {recap.map((line, i) => (
                  <li key={i}>
                    <MathMarkdown kind="inline">{line}</MathMarkdown>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <div className="apollo-report__next apollo-report__tail">
            <h2 className="t-label apollo-report__heading">Next step</h2>
            <div className="t-lead t-lead--ink">
              <MathMarkdown kind="inline">{feedback.next_step}</MathMarkdown>
            </div>
          </div>
        </div>
      )}

      <div className="apollo-report__body">
        {hasTopics ? (
          <>
            <h2 id="apollo-report-topics" className="t-label apollo-report__heading">
              Topics
            </h2>
            <TopicScorecard topics={topics as TopicCredit[]} feedback={feedback} />
          </>
        ) : null}
        {!hasSummary && (
          <Disclosure
            defaultOpen
            summary={<span>Diagnostic narrative</span>}
          >
            <MathMarkdown kind="model">{diagnostic_narrative}</MathMarkdown>
          </Disclosure>
        )}
      </div>

      <div className="apollo-report__tail apollo-report__actions-wrap">
        <div className="apollo-report__actions">
          <button
            onClick={() => act("next", onNext)}
            disabled={busy}
            aria-busy={active === "next" || undefined}
            type="button"
            className="btn"
          >
            {active === "next" ? "Loading…" : "Next problem"}
          </button>
          <button
            onClick={() => act("retry", onRetry)}
            disabled={busy}
            aria-busy={active === "retry" || undefined}
            type="button"
            className="link link--ui"
          >
            {active === "retry" ? "Restarting…" : "Try again from scratch"}
          </button>
          <button
            onClick={() => act("end", onEnd)}
            disabled={busy}
            aria-busy={active === "end" || undefined}
            type="button"
            className="link link--ui"
          >
            {active === "end" ? "Ending…" : "End session"}
          </button>
        </div>
      </div>
    </section>
  );
}
