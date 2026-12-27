"use client";

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";

import { ApolloApiError, sendChat } from "@/lib/apollo/api";
import type { ChatAside, ChatResponse, CoveredTopic, DoneResponse } from "@/lib/apollo/api";
import { GRADING_STAGE, sendChatStreamed } from "@/lib/apollo/chatStream";
import { apolloTurnStreamingEnabled } from "@/lib/flags";
import MathMarkdown from "@/components/MathMarkdown";
import { SourceNotes } from "@/components/chat/SourceNotes";
import { Owl } from "@/components/owl/Owl";
import { Transcript } from "@/components/chat/Transcript";
import { Turn } from "@/components/chat/Turn";
import type { ComposerHandle } from "@/components/chat/Composer";
import { ApolloComposer } from "./ApolloComposer";
import { Notice } from "@/components/ui/Notice";
import { DUR, EASE } from "@/lib/motion";
import ApolloErrorSurface from "./ApolloErrorSurface";
import ApolloGradingProgress, { GRADING_PANEL_DELAY_MS } from "./ApolloGradingProgress";
import ApolloTurnWait, { nextTrail } from "./ApolloTurnWait";
import ApolloFinishLine from "./ApolloFinishLine";
import { isEchoOfApolloTurn } from "./echoGuard";

// A chat turn. `intent`/`aside` are only ever set on apollo-role turns:
// `intent === "reference_aside"` (from a live reply or transcript reload)
// renders the distinct Hoot "From the course materials" card instead of a
// normal persona bubble. `aside` (citations included) comes from a live
// `sendChat` response or from the session snapshot's replay of stored aside
// metadata; asides persisted before the backend stored that metadata reload
// with the `intent` tag but no citations.
export interface ChatMessage {
  // Client-only stable row key (DESIGN.md 5.3 "Rise"): set at creation, never
  // sent to the backend. The provisional streamed reply keeps the in-flight
  // row's id, and the settled turn keeps it again, so the wait row, the
  // provisional reply and the settled reply are one keyed row.
  id?: string;
  role: string;
  content: string;
  intent?: string;
  aside?: ChatAside;
}

// Live progress for a STREAMED turn; null on the blocking path and between
// turns. `note` is the backend's own phase copy for the in-flight placeholder
// (cleared when the reply lands, re-set by any later phase); `replied` flips
// once Apollo's text is in the transcript; `grading` latches when the turn
// turns out to be an auto-done and grading is running behind the reply.
interface TurnProgress {
  // Stable id of the in-flight row (wait → provisional reply → settled).
  id: string;
  // Trail words reached so far, from the `working` stage token.
  stages: string[];
  note: string | null;
  replied: boolean;
  grading: boolean;
}

// The apollo-role turns a settled response becomes. Shared by both transports
// so the reference-aside shape can never diverge between them: an aside turn
// is TWO bubbles (the Hoot card, then the persona's resume line), everything
// else is one. `wasAskMode` only tags the live-only "hoot_answer" attribution.
export function apolloTurnMessages(resp: ChatResponse, wasAskMode: boolean): ChatMessage[] {
  if (resp.message_kind === "reference_aside" && resp.aside) {
    return [
      {
        role: "apollo",
        content: resp.aside.text,
        intent: "reference_aside",
        aside: resp.aside,
      },
      { role: "apollo", content: resp.apollo_reply },
    ];
  }
  return [
    {
      role: "apollo",
      content: resp.apollo_reply,
      intent: wasAskMode ? "hoot_answer" : undefined,
    },
  ];
}

interface Props {
  sessionId: number;
  // The session's course: who may have a sketch read or speech turned into text.
  // Null hides Sketch and Talk.
  courseId: number | null;
  initialMessages: ChatMessage[];
  // Server-authoritative Ask Hoot visibility: mirrors the backend aside gate
  // (INTERACTION4 + concept allowlist). Off-allowlist concepts must not show
  // the button — the backend would silently treat ask_hoot as a normal
  // teaching turn. Missing field (older backend) reads as hidden.
  askHootAvailable?: boolean;
  onCoverageSnapshot: (topics: CoveredTopic[]) => void;
  onDoneClicked: () => void;
  // Item #5: when chat detects a "done" intent and the student affirms,
  // the backend executes handle_done inline and embeds the result in
  // the chat response. We forward that pre-fetched result to the parent
  // so it can render the report without a redundant API call.
  onDoneFromChat?: (result: DoneResponse) => void;
  // P2.2 rehydration: the graded-topic snapshot carried by the session
  // state, so a reload / resume mid-attempt keeps the meter and the Done
  // guard instead of silently dropping both until the next turn. Null (or a
  // backend that doesn't serve the counts on the snapshot) ⇒ pre-P2.2
  // behavior — no meter, unguarded Done — until a chat response reports them.
  initialCoverage?: GradedCoverage | null;
  // Raised by the parent for ANY in-flight session action — a Done grade or a
  // "Start over" — and used only to gate input.
  disabled?: boolean;
  // True ONLY while a CLICKED Done grade is in flight; never raised for
  // "Start over". Together with the stream's own auto-done signal it drives
  // both the staged-progress panel and the Done button's loading state, so the
  // two can never disagree about whether a grade is running.
  grading?: boolean;
  // Presentation only: a send, Ask Hoot, Done or "Grade anyway".
  onConversationAction?: () => void;
  // A session-action failure owned by the page (Done with nothing taught,
  // Start over). Shown in the chat's one small error line, so the page has
  // no error row of its own to push the stage around.
  pageError?: ApolloApiError | Error | null;
  onDismissPageError?: () => void;
}

// P2.2 pre-Done coverage. Both counts come from the chat response; the meter
// stays hidden until a turn has reported them (older backend ⇒ no meter, no
// Done guard — the pre-P2.2 behavior exactly).
export interface GradedCoverage {
  total: number;
  open: number;
}

// A response only updates the meter when BOTH counts came back as finite
// numbers and the totals are self-consistent; anything else keeps the last
// known snapshot rather than flashing a wrong count at the student.
export function readGradedCoverage(resp: {
  graded_topic_total?: number;
  open_graded_topics?: number;
}): GradedCoverage | null {
  const { graded_topic_total: total, open_graded_topics: open } = resp;
  if (typeof total !== "number" || typeof open !== "number") return null;
  if (!Number.isFinite(total) || !Number.isFinite(open)) return null;
  if (total <= 0 || open < 0 || open > total) return null;
  return { total, open };
}

// "3 of 5 topics addressed — 2 still open" / "All 5 topics addressed".
export function coverageMeterLabel(coverage: GradedCoverage): string {
  const addressed = coverage.total - coverage.open;
  if (coverage.open === 0) {
    return `All ${coverage.total} topics addressed`;
  }
  return `${addressed} of ${coverage.total} topics addressed — ${coverage.open} still open`;
}

// The Done-guard copy (design spec P2.2). Singular/plural matters here: this
// is the sentence that decides whether a student walks into an unfair grade.
export function doneWarningText(open: number): string {
  const subject = open === 1 ? "1 topic is unaddressed" : `${open} topics are unaddressed`;
  return `${subject} — Apollo's last question is one of them. Grade anyway?`;
}

function newId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `m-${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
}

function withIds(messages: ChatMessage[]): ChatMessage[] {
  return messages.map((m) => (m.id ? m : { ...m, id: newId() }));
}

// Grace mirror for the dock swap: the composer stays (disabled) for the same
// 600ms the grading panel hides its visible row, so a fast grade never
// flashes the dock. Purely presentational; the grading component keeps its
// own timers and contract.
function useGraceElapsed(active: boolean): boolean {
  const [fired, setFired] = useState(false);
  useEffect(() => {
    if (!active) return;
    const t = setTimeout(() => setFired(true), GRADING_PANEL_DELAY_MS);
    return () => {
      clearTimeout(t);
      setFired(false);
    };
  }, [active]);
  return active && fired;
}

export default function ApolloChat({
  sessionId,
  courseId,
  initialMessages,
  askHootAvailable = false,
  onCoverageSnapshot,
  onDoneClicked,
  onDoneFromChat,
  initialCoverage = null,
  disabled,
  grading = false,
  onConversationAction,
  pageError = null,
  onDismissPageError,
}: Props) {
  const [messages, setMessages] = useState(() => withIds(initialMessages));
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<ApolloApiError | Error | null>(null);
  // The failed send's text is back in the box.
  const [unsent, setUnsent] = useState(false);
  const [askMode, setAskMode] = useState(false);
  // Ask Hoot is capped at 3 questions per session. Reloaded history carries
  // no counter of its own, so seed it by counting transcript turns already
  // tagged `reference_aside` (same tag the aside card itself keys on).
  const [asideCount, setAsideCount] = useState(
    () => initialMessages.filter((m) => m.intent === "reference_aside").length,
  );
  // P2.2: last graded-topic snapshot the backend reported, and whether the
  // Done click is currently held behind the unaddressed-topics confirm.
  // Seeded from the session snapshot so a reload mid-attempt doesn't drop the
  // meter and silently un-guard Done.
  const [coverage, setCoverage] = useState<GradedCoverage | null>(initialCoverage);
  const [confirmingDone, setConfirmingDone] = useState(false);
  // Streamed (or blocking) turn progress; null between turns.
  const [turn, setTurn] = useState<TurnProgress | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const composerRef = useRef<ComposerHandle | null>(null);
  // The composer unmounts while the grading row is up. Its draft is mirrored here so a failed
  // grade hands the student back what they had typed (the draft used to live in this component).
  const draftStore = useRef("");
  const dockRef = useRef<HTMLDivElement | null>(null);
  const keepTeachingRef = useRef<HTMLButtonElement | null>(null);
  const ASK_HOOT_CAP = 3;
  const askHootCapped = asideCount >= ASK_HOOT_CAP;
  // Derived, never trusted from `confirmingDone` alone: the guard is "open"
  // only while the notice is actually on screen, so the Done button can never
  // be left disabled by a warning that stopped rendering (e.g. a later turn
  // closed the last open topic).
  const doneGuardOpen = confirmingDone && coverage !== null && coverage.open > 0;

  function enterAskMode() {
    if (!askHootAvailable || askHootCapped) return;
    setAskMode(true);
  }

  function cancelAskMode() {
    setAskMode(false);
  }

  // Done is guarded, never blocked: with open graded topics a click opens the
  // warning, and grading requires an explicit "Grade anyway". The Done button
  // itself is disabled while the warning is up, so a double-click can't blow
  // past a warning the student never read. No coverage snapshot (older
  // backend) ⇒ straight through, as before.
  function handleDoneClick() {
    onConversationAction?.();
    if (coverage && coverage.open > 0) {
      setConfirmingDone(true);
      return;
    }
    onDoneClicked();
  }

  // Dismissing the guard hands focus to the composer — the action the button
  // promises — instead of stranding it on the just-disabled Done button.
  function dismissDoneGuard() {
    setConfirmingDone(false);
    requestAnimationFrame(() => composerRef.current?.focus());
  }

  // Re-pin the transcript to the bottom on every change that adds height:
  // a new row, the wait row, a new trail word, the reply landing.
  const trailLength = turn?.stages.length ?? 0;
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    el.scrollTop = el.scrollHeight;
  }, [messages, sending, trailLength]);

  // Move focus into the guard when it opens: the Done button goes disabled at
  // the same moment, and a keyboard student left focused on a disabled control
  // would be stranded (and would never reach the decision).
  useEffect(() => {
    if (doneGuardOpen) keepTeachingRef.current?.focus();
  }, [doneGuardOpen]);

  async function handleSend(rawDraft: string) {
    if (disabled) return;
    if (!rawDraft.trim() || sending) return;
    const myMsg = rawDraft.trim();
    // Echo guard (P0.6): a message that is essentially Apollo's own last turn
    // copied back would be graded as the student's words. Confirm-gated, not
    // a hard block — window.confirm matches the restart precedent — and the
    // draft stays in the composer on cancel so the student can rewrite it.
    const lastApolloMessage =
      [...messages].reverse().find((m) => m.role === "apollo")?.content ?? "";
    if (
      isEchoOfApolloTurn(myMsg, lastApolloMessage) &&
      !window.confirm(
        "That looks like Apollo's last message copied back. Apollo can only " +
          "learn from your own words — send it anyway?",
      )
    ) {
      return;
    }
    onConversationAction?.();
    const wasAskMode = askMode;
    composerRef.current?.clear();
    draftStore.current = "";
    setError(null);
    onDismissPageError?.();
    // The student kept teaching, so any pending Done warning is stale.
    setConfirmingDone(false);
    setMessages((m) => [...m, { id: newId(), role: "student", content: myMsg }]);
    setSending(true);

    // The ONLY thing the kill switch changes is which awaited call produces
    // the `ChatResponse`. Everything downstream of it — the settled-turn
    // reconciliation, the error surface, the rollback rule — is one
    // implementation shared by both transports.
    const streaming = apolloTurnStreamingEnabled();
    // One id for the in-flight row on BOTH transports: the wait row, the
    // provisional streamed reply and the first settled message share it, so
    // the reply takes over the wait's row instead of replacing it.
    const turnId = newId();
    setTurn({ id: turnId, stages: [], note: null, replied: false, grading: false });
    // Local mirror of `turn.replied`: the settle and catch paths below need it
    // synchronously, and a React state read here would be one render behind.
    let replied = false;

    try {
      const resp = streaming
        ? await sendChatStreamed(sessionId, myMsg, wasAskMode, {
            onWorking: (stage, note) =>
              setTurn((t) =>
                t
                  ? {
                      ...t,
                      note,
                      stages: nextTrail(t.stages, stage),
                      grading: t.grading || stage === GRADING_STAGE,
                    }
                  : t,
              ),
            onReply: (text) => {
              // Guard, not an assertion: a second `reply` would append a
              // second provisional row while the settle path only ever slices
              // ONE off. Ignore any repeat.
              if (replied) return;
              replied = true;
              // Apollo's text is final at this point, so it goes into the
              // transcript immediately — on an auto-done turn the student
              // reads it while grading is still running.
              setMessages((m) => [
                ...m,
                {
                  id: turnId,
                  role: "apollo",
                  content: text,
                  intent: wasAskMode ? "hoot_answer" : undefined,
                },
              ]);
              setTurn((t) => (t ? { ...t, replied: true, note: null } : t));
            },
          })
        : await sendChat(sessionId, myMsg, wasAskMode);

      // Reconcile from the terminal payload exactly as the blocking path
      // reconciles from its response body — they are the same object. The
      // provisional streamed row is dropped first, because the settled shape
      // may be two turns (a reference aside) rather than one. The first
      // settled message keeps the in-flight row's id.
      const settled = apolloTurnMessages(resp, wasAskMode).map((msg, i) => ({
        ...msg,
        id: i === 0 ? turnId : newId(),
      }));
      setMessages((m) => [...(replied ? m.slice(0, -1) : m), ...settled]);
      if (
        resp.message_kind === "reference_aside" &&
        resp.aside &&
        resp.intent_executed?.intent === "reference_question"
      ) {
        setAsideCount(resp.intent_executed.aside_count);
      }
      // Ask-mode always exits once the response lands, aside or not.
      if (wasAskMode) setAskMode(false);
      onCoverageSnapshot(resp.covered_topics ?? []);
      const nextCoverage = readGradedCoverage(resp);
      if (nextCoverage) setCoverage(nextCoverage);
      if (resp.intent_executed?.intent === "done" && onDoneFromChat) {
        onDoneFromChat(resp.intent_executed.result);
      }
    } catch (err) {
      setError(err as Error);
      // Pop the optimistic student turn, as this path always has — UNLESS the
      // stream already delivered Apollo's reply. Past that point the backend
      // has the turn's final text and finishes it server-side even if the
      // connection died, so tearing a reply the student already read back off
      // the screen would be the dishonest option, not the safe one.
      //
      // `replied` is the RIGHT key for that rule, and the ordering is what
      // makes it right: backend `chat.py` emits the reply phase, then
      // persists the reply row, and only then can any later failure raise an
      // in-band `error` frame. So a reply the student has seen is already
      // durable. Do not "fix" this to roll back unconditionally — that would
      // delete a turn a refresh will show.
      setUnsent(!replied);
      if (!replied) {
        setMessages((m) => m.slice(0, -1));
        composerRef.current?.restore(rawDraft);
      }
    } finally {
      setSending(false);
      setTurn(null);
    }
  }

  const hasConversation = messages.length > 0 || sending;
  // Grading runs for a clicked Done (parent-owned `grading`) and for an
  // auto-done turn, which the stream announces mid-turn as `working(grading)`.
  // Both mount the SAME staged panel — mount/unmount is its whole API.
  const showGradingPanel = grading || turn?.grading === true;
  const gradingVisible = useGraceElapsed(showGradingPanel);
  // Keyboard focus must not fall to <body> when the compose block (Done button, textarea)
  // unmounts for the grading row: park it on the dock, and hand it back to the composer if
  // grading fails and the compose block returns.
  const wasGradingVisible = useRef(false);
  useEffect(() => {
    const dock = dockRef.current;
    if (gradingVisible) {
      wasGradingVisible.current = true;
      if (dock && dock.contains(document.activeElement)) dock.focus({ preventScroll: true });
    } else if (wasGradingVisible.current) {
      wasGradingVisible.current = false;
      const active = document.activeElement;
      if (active === dock || active === document.body) requestAnimationFrame(() => composerRef.current?.focus());
    }
  }, [gradingVisible]);
  // The in-flight placeholder is the pre-reply affordance. Once Apollo's reply
  // is on screen it disappears — unless a LATER phase reports in (the contract
  // allows `working` after `reply`), in which case it comes back carrying that
  // phase's copy. The grading phase is excluded because the staged panel in
  // the dock is already narrating it; two narrations of one wait is noise.
  const showThinkingTurn = !showGradingPanel && (!turn?.replied || turn.note !== null);
  const waiting = sending && showThinkingTurn && turn !== null;
  // Existing fallback copy until the first frame (the whole wait on the
  // blocking transport).
  const waitSentence = turn?.note ?? "thinking…";

  // The one owl: on the wait row while waiting, in the dock once the grading
  // row is visible, otherwise standing at the latest Apollo/Hoot row.
  const lastReplyId = [...messages].reverse().find((m) => m.role !== "student")?.id;
  const owlRowId = gradingVisible ? null : waiting ? "__wait__" : lastReplyId;

  // One flat keyed array, so the wait row and the reply that replaces it are
  // the same element to React and to AnimatePresence.
  const rows: React.ReactNode[] = messages.map((m) => {
    const id = m.id ?? "";
    if (m.role === "student") {
      return (
        <Turn key={id} speaker="student" label="You">
          <MathMarkdown kind="plain">{m.content}</MathMarkdown>
        </Turn>
      );
    }
    const owl =
      owlRowId === id ? (
        <Owl pose="stand" size="sm" flight="turn" className="turn__owl" />
      ) : undefined;
    const body = (
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.div
          key="reply"
          className="apollo-turn__reply"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.2, ease: EASE.out }}
        >
          {m.intent === "reference_aside" || m.intent === "hoot_answer" ? (
            <div role="note" aria-label="Hoot — from the course materials">
              <MathMarkdown kind="model" notes={false}>{m.content}</MathMarkdown>
              <SourceNotes text={m.content} citations={m.aside?.citations ?? []} linkable />
            </div>
          ) : (
            <MathMarkdown kind="model">{m.content}</MathMarkdown>
          )}
        </motion.div>
      </AnimatePresence>
    );
    if (m.intent === "reference_aside" || m.intent === "hoot_answer") {
      const inScope = m.aside ? m.aside.in_scope : true;
      return (
        <Turn
          key={id}
          speaker="hoot-aside"
          label="Hoot"
          sublabel={m.intent === "reference_aside" && inScope ? "from the course materials" : undefined}
          inScope={inScope}
          owl={owl}
        >
          {body}
        </Turn>
      );
    }
    return (
      <Turn key={id} speaker="apollo" label="Apollo" owl={owl}>
        {body}
      </Turn>
    );
  });
  if (waiting && turn) {
    // Before the reply this row carries the in-flight id, so the reply
    // takes over this exact row; a phase reported AFTER the reply gets its
    // own row below it.
    const waitKey = turn.replied ? `${turn.id}:later` : turn.id;
    rows.push(
      <Turn
        key={waitKey}
        // askMode is still true while an ask-mode send is in flight, so it
        // names the speaker the student is actually waiting on.
        speaker={askMode ? "hoot-aside" : "apollo"}
        label={askMode ? "Hoot" : "Apollo"}
        busy
        owl={<Owl pose="flying" size="sm" flight="turn" className="turn__owl" />}
      >
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.div
            key="wait"
            exit={{ opacity: 0, y: "-100%", transition: { duration: 0.2 } }}
          >
            <ApolloTurnWait sentence={waitSentence} stages={turn.stages} />
          </motion.div>
        </AnimatePresence>
      </Turn>,
    );
  }

  const sendLabel = sending ? "Sending…" : askMode ? "Ask" : "Send";

  return (
    <section className="apollo-stage apollo-chat">
      <motion.div ref={scrollRef} className="scroller" layoutScroll>
        <div className="folio">
          {!hasConversation && (
            // Apollo and its opening line sit together: the owl, and the line as a
            // speech bubble coming from it. The owl carries `flight`, so it flies
            // from here to its first transcript row.
            <div className="apollo-chat__welcome">
              <Owl pose="stand" size="md" flight="turn" />
              <p className="apollo-bubble">I&apos;m listening — walk me through your thinking.</p>
            </div>
          )}
          {/* Always mounted: its role="status" paragraph must exist, empty,
              before the first wait sentence arrives or it is not announced. */}
          <Transcript
            conversationKey={`apollo-${sessionId}`}
            status={waiting ? waitSentence.replaceAll("...", "…") : ""}
          >
            {rows}
          </Transcript>
        </div>
      </motion.div>

      {/* layout="position": the dock's height change slides its top edge. A
          full `layout` animates size by scale and visibly stretched the
          composer and the grading row during the swap. */}
      <motion.div ref={dockRef} tabIndex={-1} layout="position" className="dock apollo-dock" transition={{ layout: { duration: DUR.roll, ease: EASE.out } }}>
        <div className="folio apollo-dock__inner">
          <AnimatePresence initial={false}>
            {doneGuardOpen && coverage && (
              <Notice key="done-guard" tone="warning" role="alert" label="Before you finish">
                <p className="apollo-guard__text">{doneWarningText(coverage.open)}</p>
                <div className="confirm__actions">
                  <button
                    ref={keepTeachingRef}
                    onClick={dismissDoneGuard}
                    type="button"
                    className="btn btn--sm"
                  >
                    Keep teaching
                  </button>
                  <button
                    onClick={() => {
                      onConversationAction?.();
                      setConfirmingDone(false);
                      onDoneClicked();
                    }}
                    disabled={disabled || sending}
                    type="button"
                    className="link link--ui"
                  >
                    Grade anyway
                  </button>
                </div>
              </Notice>
            )}
          </AnimatePresence>

          {/* One small line floating just above the dock's content: it fades in
              place and takes no room, so nothing moves when an error arrives. */}
          <div className="apollo-error-slot">
            <ApolloErrorSurface
              compact
              unsent={error !== null && unsent}
              error={error ?? pageError}
              onDismiss={() => {
                setError(null);
                onDismissPageError?.();
              }}
            />
          </div>

          {/* Staged progress for the 6-20s grade. Mounted at t=0 of the grade
              (its live region must exist, empty, from the start); its visible
              row appears after its own 600ms grace. ONE mount site for both
              drivers: the clicked-Done request (parent `grading`) and an
              auto-done turn (`turn.grading`). Never `busy`. */}
          {showGradingPanel && <ApolloGradingProgress />}

          <AnimatePresence mode="popLayout" initial={false}>
            {!gradingVisible && (
              <motion.div
                key="compose"
                className="apollo-dock__compose"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: DUR.swap }}
              >
                <ApolloComposer
                  ref={composerRef}
                  courseId={courseId}
                  enterSends
                  draftStore={draftStore}
                  onSend={(text) => void handleSend(text)}
                  placeholder={
                    askMode
                      ? "Ask a question about the course material…"
                      : "Teach Apollo in your own words…"
                  }
                  busy={disabled || sending}
                  inputDisabled={disabled || sending}
                  sendLabel={sendLabel}
                  mode={askMode ? "ask" : undefined}
                  header={
                    askHootAvailable ? (
                      // Folds open/closed (grid rows) instead of mounting, so the composer
                      // grows by the line rather than jumping. The live region stays
                      // separate and only carries text while ask mode is on.
                      <div className="apollo-ask-fold" data-open={askMode}>
                        <div inert={!askMode || undefined} aria-hidden={!askMode || undefined}>
                          <div className="apollo-ask-status t-label">
                            <span>Type in your question above and click &apos;Ask&apos;</span>
                            <button onClick={cancelAskMode} type="button" className="link link--ui">
                              Cancel
                            </button>
                          </div>
                        </div>
                        <span className="sr-only" aria-live="polite">
                          {askMode ? "Type in your question above and click 'Ask'" : ""}
                        </span>
                      </div>
                    ) : undefined
                  }
                  extraActions={
                    askHootAvailable && !askMode ? (
                      <button
                        onClick={enterAskMode}
                        disabled={disabled || sending || askHootCapped}
                        type="button"
                        title={
                          askHootCapped
                            ? "You've used all 3 Ask Hoot questions for this session."
                            : undefined
                        }
                        aria-label={
                          askHootCapped
                            ? "Unsure? Ask Hoot! You've used all 3 Ask Hoot questions for this session."
                            : "Unsure? Ask Hoot!"
                        }
                        className="link link--ui apollo-ask-hoot"
                      >
                        Unsure? Ask Hoot!
                      </button>
                    ) : undefined
                  }
                />
                <ApolloFinishLine
                  coverage={coverage}
                  grading={showGradingPanel}
                  doneDisabled={!!disabled || sending || doneGuardOpen}
                  onDone={handleDoneClick}
                />
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </motion.div>
    </section>
  );
}
