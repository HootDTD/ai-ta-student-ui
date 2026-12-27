"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";

import MathMarkdown from "@/components/MathMarkdown";
import type { ComposerHandle } from "@/components/chat/Composer";
import { ApolloComposer } from "./ApolloComposer";
import { SourceNotes } from "@/components/chat/SourceNotes";
import { Transcript } from "@/components/chat/Transcript";
import { Turn } from "@/components/chat/Turn";
import { Owl } from "@/components/owl/Owl";
import { ConfirmInline } from "@/components/ui/ConfirmInline";
import { ApolloApiError } from "@/lib/apollo/api";
import type { PracticeAction, PracticeReply, PracticeTurnBody } from "@/lib/apollo/practiceApi";
import { STAGE_NAMES, type ApolloStageViewProps, type PracticeView, type StageRecap } from "@/lib/apollo/stages";
import { composerPrompt, dropControl, helpHeld, hintBudget, hintControl, stepList } from "@/lib/apollo/tutorHelp";
import { sendTurn } from "@/lib/apollo/tutorStream";
import { draftSent, failurePlan, serverHasMessage, shouldPoll, tryAgain } from "@/lib/apollo/tutorTurn";
import ApolloErrorSurface from "./ApolloErrorSurface";
import ApolloRecapPanel from "./ApolloRecapPanel";
import ApolloStepList from "./ApolloStepList";
import ApolloTurnWait from "./ApolloTurnWait";

const POLL_MS = 3000;
/** A hint or more help stores no student message, so Hoot's row says what was asked. */
const ASKED: Partial<Record<PracticeAction, string>> = {
  hint: "You asked for a hint.",
  more_help: "You asked for more help.",
};

/** The turn this view sent last: what it shows until the snapshot holds it. */
interface LocalTurn {
  action: PracticeAction;
  sent: string | null;
  /** The last `turn_index` on screen when it was sent. */
  after: number;
  reply: PracticeReply | null;
  note: string | null;
}

interface Failure {
  error: Error;
  /** Nothing to tell the student (a lost open race). */
  quiet: boolean;
  dismissed: boolean;
  /** The message this send carried is still only in the box. */
  unsent: boolean;
}

export default function ApolloTutorChat({
  sessionId,
  state,
  reload,
  onBackToProblems,
  onConversationAction,
  onProgressChanged,
  startStage,
  busy,
  error: pageError,
  onDismissError,
}: ApolloStageViewProps) {
  const [turn, setTurn] = useState<LocalTurn | null>(null);
  const [sending, setSending] = useState(false);
  const [failure, setFailure] = useState<Failure | null>(null);
  // Set while the snapshot could not be re-read; the poll keeps trying.
  const [unread, setUnread] = useState<Error | null>(null);
  // What a turn's response or error body said, in case it is newer than the snapshot.
  const [answered, setAnswered] = useState<{ practice?: PracticeView; recap?: StageRecap }>({});
  const [confirmingDrop, setConfirmingDrop] = useState(false);
  const openSent = useRef(false);
  // The turn whose control gets focus back once it is enabled again.
  const refocus = useRef<PracticeAction | null>(null);
  const hintRef = useRef<HTMLButtonElement>(null);
  const moreHelpRef = useRef<HTMLButtonElement>(null);
  const unsent = useRef<{ text: string; after: number } | null>(null);
  const composerRef = useRef<ComposerHandle | null>(null);
  const draftStore = useRef("");
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const recapRef = useRef<HTMLElement | null>(null);

  // A practice session's snapshot always carries `practice`.
  const stored = state.practice!;
  const practice = answered.practice && answered.practice.rev > stored.rev ? answered.practice : stored;
  const recap = state.recap ?? answered.recap;

  function clearDraft() {
    if (unsent.current && draftStore.current.trim() === unsent.current.text) {
      composerRef.current?.clear();
      draftStore.current = "";
    }
    unsent.current = null;
    setFailure((f) => f && { ...f, unsent: false });
  }

  const reread = useCallback(async () => {
    try {
      await reload();
      setUnread(null);
    } catch (e) {
      setUnread(e as Error);
    }
  }, [reload]);

  async function send(body: PracticeTurnBody) {
    const after = state.messages.at(-1)?.turn_index ?? -1;
    const sent = body.message ?? null;
    if (body.action !== "open") onConversationAction();
    unsent.current = draftSent(body, after);
    refocus.current = body.action === "open" ? null : body.action;
    setConfirmingDrop(false);
    setSending(true);
    setFailure(null);
    onDismissError();
    setTurn({ action: body.action, sent, after, reply: null, note: null });
    try {
      const result = await sendTurn(sessionId, body, {
        onReceived: clearDraft,
        onWorking: (_stage, note) => setTurn((t) => t && { ...t, note }),
        onReply: (reply) => setTurn((t) => t && { ...t, reply }),
      });
      clearDraft();
      setTurn((t) => t && { ...t, reply: result.reply });
      setAnswered(result);
      await reread();
    } catch (e) {
      const plan = failurePlan(e, undefined, body.action);
      // A reply already on screen is committed, so it stays.
      setTurn((t) => (t?.reply ? t : null));
      if (plan.practice || plan.recap) setAnswered(plan);
      setFailure({ error: e as Error, quiet: !plan.showError, dismissed: false, unsent: unsent.current !== null });
      if (plan.reread) await reread();
    } finally {
      setSending(false);
    }
  }

  // No dependency list: the ref makes this one send, also under React's double effect.
  useEffect(() => {
    if (openSent.current || practice.opened || practice.in_flight || practice.finished || state.closed) return;
    openSent.current = true;
    void send({ action: "open", rev: practice.rev });
  });

  // The snapshot can show the message arrived even though the send failed.
  useEffect(() => {
    const u = unsent.current;
    if (u && serverHasMessage(state.messages, u.text, u.after)) clearDraft();
  }, [state.messages]);

  const polling = !sending && (unread !== null || shouldPoll(practice));
  useEffect(() => {
    if (!polling) return;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;
    const next = () => {
      timer = setTimeout(async () => {
        await reread();
        if (!stopped) next();
      }, POLL_MS);
    };
    next();
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [polling, reread]);

  // Once, and only for an attempt that finished while this view was up.
  const finishedBefore = useRef(practice.finished);
  useEffect(() => {
    if (!practice.finished || finishedBefore.current) return;
    finishedBefore.current = true;
    onProgressChanged();
  }, [practice.finished, onProgressChanged]);

  const messages = state.messages.map((m) => ({
    student: m.role === "student",
    content: m.content,
    citations: m.citations ?? [],
    asked: m.action && ASKED[m.action],
  }));
  if (turn?.sent && !serverHasMessage(state.messages, turn.sent, turn.after)) {
    messages.push({ student: true, content: turn.sent, citations: [], asked: undefined });
  }
  const unstored = turn?.reply && !state.messages.some((m) => m.id === turn.reply?.id) ? turn.reply : null;
  if (unstored) {
    const { content, citations } = unstored;
    messages.push({ student: false, content, citations, asked: ASKED[turn!.action] });
  }

  const waiting = sending ? !turn?.reply : !!practice.in_flight;
  const sentence = turn?.note ?? "thinking…";
  const blocked = sending || !practice.opened || !!practice.in_flight;

  // Disabling the box while a turn runs drops keyboard focus to the page.
  useEffect(() => {
    const action = refocus.current;
    if (blocked || !action) return;
    refocus.current = null;
    if (document.activeElement !== document.body) return;
    const control = action === "hint" ? hintRef.current : action === "more_help" ? moreHelpRef.current : null;
    (control ?? composerRef.current)?.focus();
  }, [blocked]);

  const finished = !!recap;
  useEffect(() => {
    if (finished) queueMicrotask(onConversationAction);
  }, [finished, onConversationAction]);

  // What was on screen at mount: a reload opens at the bottom.
  const mountedRows = useRef(messages.length);
  const fromHoot = messages.at(-1)?.student === false;
  useEffect(() => {
    // Nothing here may be returned: scrollIntoView gives a promise in newer Chrome, which React would call as a cleanup.
    if (recap) {
      recapRef.current?.scrollIntoView({ block: "nearest" });
      return;
    }
    const scroller = scrollRef.current;
    if (!scroller) return;
    const row = scroller.querySelector<HTMLElement>(".transcript > .turn:last-child");
    const arrived = !waiting && fromHoot && messages.length > mountedRows.current;
    // A reply taller than the view is read from its first line.
    if (arrived && row && row.offsetHeight > scroller.clientHeight) row.scrollIntoView({ block: "start" });
    else scroller.scrollTop = scroller.scrollHeight;
  }, [messages.length, fromHoot, waiting, recap]);

  // Rows are only ever appended, so a speaker's count is a stable key: the wait
  // row and the reply that replaces it share one.
  const counts = { student: 0, hoot: 0 };
  const lastHoot = messages.findLastIndex((m) => !m.student);
  const rows = messages.map((m, i) => {
    if (m.student) {
      return (
        <Turn key={`student-${counts.student++}`} speaker="student" label="You">
          <MathMarkdown kind="plain">{m.content}</MathMarkdown>
        </Turn>
      );
    }
    return (
      <Turn
        key={`hoot-${counts.hoot++}`}
        speaker="apollo"
        label="Hoot"
        sublabel={m.asked}
        owl={!waiting && i === lastHoot ? <Owl pose="stand" size="sm" flight="turn" className="turn__owl" /> : undefined}
      >
        <motion.div className="apollo-turn__reply" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
          <MathMarkdown kind="model" notes={false}>
            {m.content}
          </MathMarkdown>
          {m.citations.length > 0 && <SourceNotes text={m.content} citations={m.citations} linkable />}
        </motion.div>
      </Turn>
    );
  });
  if (waiting) {
    rows.push(
      <Turn
        key={`hoot-${counts.hoot}`}
        speaker="apollo"
        label="Hoot"
        busy
        owl={<Owl pose="flying" size="sm" flight="turn" className="turn__owl" />}
      >
        <ApolloTurnWait sentence={sentence} stages={[]} />
      </Turn>,
    );
  }

  const failed = failure && !failure.quiet ? failure : null;
  // "Still working on your last message" stops being true when that turn ends.
  const outdated =
    !sending &&
    !practice.in_flight &&
    failed?.error instanceof ApolloApiError &&
    failed.error.errorCode === "practice_turn_in_progress";
  const retry =
    sending || unread
      ? null
      : failed
        ? failurePlan(failed.error, practice).retry
        : failure || practice.pending
          ? tryAgain(practice)
          : null;
  const sendError = failed && !failed.dismissed && !outdated ? failed : null;
  const errorLine = (
    <ApolloErrorSurface
      compact
      unsent={sendError?.unsent}
      error={sendError?.error ?? unread ?? pageError}
      onDismiss={() => {
        setFailure((f) => f && { ...f, dismissed: true });
        setUnread(null);
        onDismissError();
      }}
    />
  );
  const steps = stepList(practice);
  const hint = hintControl(practice);
  const drop = dropControl(practice, STAGE_NAMES);
  const spent = practice.hints.limit !== null && practice.hints.used >= practice.hints.limit;
  const held = helpHeld(practice, sending);
  const helpOff = blocked || held !== null;
  const heldBy = held ? "apollo-help-held" : undefined;
  const helpControls = (hint || spent || drop) && (
    <>
      {hint && (
        <button
          ref={hintRef}
          type="button"
          className="link link--ui"
          disabled={helpOff}
          aria-describedby={heldBy}
          onClick={() => void send({ action: "hint", rev: practice.rev })}
        >
          {hint}
        </button>
      )}
      {!hint && spent && (
        <button type="button" className="link link--ui" disabled>
          No hints left
        </button>
      )}
      {drop && (
        <button
          ref={moreHelpRef}
          type="button"
          className="link link--ui"
          disabled={helpOff}
          aria-describedby={heldBy}
          onClick={() => setConfirmingDrop(true)}
        >
          {drop.label}
        </button>
      )}
    </>
  );

  return (
    <section className="apollo-stage apollo-chat apollo-tutor">
      <motion.div ref={scrollRef} className="scroller" layoutScroll>
        <div className="folio">
          {!practice.finished && <ApolloStepList steps={steps} complete={practice.stage === 2} hints={hintBudget(practice)} />}
          <Transcript
            conversationKey={`apollo-tutor-${sessionId}`}
            status={waiting ? sentence.replaceAll("...", "…") : ""}
          >
            {rows}
          </Transcript>
          {recap && (
            <>
              {errorLine}
              <ApolloRecapPanel
                ref={recapRef}
                recap={recap}
                state={state}
                startStage={startStage}
                busy={busy}
                onBackToProblems={onBackToProblems}
              />
            </>
          )}
        </div>
      </motion.div>

      {!practice.finished && (
        <div className="dock apollo-dock">
          <div className="folio apollo-dock__inner">
            <div className="apollo-error-slot">{errorLine}</div>
            <div className="apollo-dock__compose">
              <AnimatePresence initial={false}>
                {retry && (
                  <motion.button
                    key="retry"
                    type="button"
                    className="btn btn--sm apollo-tutor-retry"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    onClick={() => void send(retry)}
                  >
                    Try again
                  </motion.button>
                )}
              </AnimatePresence>
              {held && helpControls && (
                <p id="apollo-help-held" className="t-small apollo-tutor-held">
                  {held}
                </p>
              )}
              {confirmingDrop && drop && !helpOff && (
                <ConfirmInline
                  question={drop.question}
                  confirmLabel={drop.confirmLabel}
                  cancelLabel={drop.cancelLabel}
                  onConfirm={() => void send({ action: "more_help", rev: practice.rev })}
                  onCancel={() => setConfirmingDrop(false)}
                  returnFocusRef={moreHelpRef}
                />
              )}
              <ApolloComposer
                ref={composerRef}
                courseId={state.search_space_id}
                enterSends
                draftStore={draftStore}
                onSend={(text) => {
                  // Cmd+Enter reaches here even while SEND is disabled.
                  if (!blocked && text.trim()) {
                    void send({ action: "answer", message: text.trim(), rev: practice.rev });
                  }
                }}
                placeholder={composerPrompt(practice)}
                extraActions={helpControls || undefined}
                busy={blocked}
                inputDisabled={blocked}
                sendLabel={sending ? "Sending…" : "Send"}
              />
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
