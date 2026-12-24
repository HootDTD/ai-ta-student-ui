"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";

import MathMarkdown from "@/components/MathMarkdown";
import { Composer, type ComposerHandle } from "@/components/chat/Composer";
import { SourceNotes } from "@/components/chat/SourceNotes";
import { Transcript } from "@/components/chat/Transcript";
import { Turn } from "@/components/chat/Turn";
import { Owl } from "@/components/owl/Owl";
import { ApolloApiError } from "@/lib/apollo/api";
import type { PracticeReply, PracticeTurnBody } from "@/lib/apollo/practiceApi";
import type { ApolloStageViewProps, PracticeView, StageRecap } from "@/lib/apollo/stages";
import { sendTurn } from "@/lib/apollo/tutorStream";
import { draftSent, failurePlan, serverHasMessage, shouldPoll, tryAgain } from "@/lib/apollo/tutorTurn";
import ApolloErrorSurface from "./ApolloErrorSurface";
import ApolloRecapPanel from "./ApolloRecapPanel";
import ApolloTurnWait from "./ApolloTurnWait";

const POLL_MS = 3000;
const STEP_WORDS = { current: "Current", own: "Done", hint: "Done", shown: "Shown", todo: "" } as const;

/** The turn this view sent last: what it shows until the snapshot holds it. */
interface LocalTurn {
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
}

export default function ApolloTutorChat({
  sessionId,
  state,
  reload,
  onBackToProblems,
  onHasConversation,
  onProgressChanged,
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
  const openSent = useRef(false);
  const refocus = useRef(false);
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
    unsent.current = draftSent(body, after);
    refocus.current = body.action !== "open";
    setSending(true);
    setFailure(null);
    onDismissError();
    setTurn({ sent, after, reply: null, note: null });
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
      setFailure({ error: e as Error, quiet: !plan.showError, dismissed: false });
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
  }));
  if (turn?.sent && !serverHasMessage(state.messages, turn.sent, turn.after)) {
    messages.push({ student: true, content: turn.sent, citations: [] });
  }
  const unstored = turn?.reply && !state.messages.some((m) => m.id === turn.reply?.id) ? turn.reply : null;
  if (unstored) messages.push({ student: false, content: unstored.content, citations: unstored.citations });

  const waiting = sending ? !turn?.reply : !!practice.in_flight;
  const sentence = turn?.note ?? "thinking…";
  const blocked = sending || !practice.opened || !!practice.in_flight;

  // Disabling the box while a turn runs drops keyboard focus to the page.
  useEffect(() => {
    if (blocked || !refocus.current) return;
    refocus.current = false;
    if (document.activeElement === document.body) composerRef.current?.focus();
  }, [blocked]);

  const hasConversation = messages.length > 0 || waiting;
  useEffect(() => onHasConversation(hasConversation), [hasConversation, onHasConversation]);

  useEffect(() => {
    if (recap) recapRef.current?.scrollIntoView({ block: "nearest" });
    else if (scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
  }, [messages.length, waiting, recap]);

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
  const errorLine = (
    <ApolloErrorSurface
      compact
      error={(failed && !failed.dismissed && !outdated ? failed.error : null) ?? unread ?? pageError}
      onDismiss={() => {
        setFailure((f) => f && { ...f, dismissed: true });
        setUnread(null);
        onDismissError();
      }}
    />
  );
  const reached = practice.steps.filter((s) => s.status !== "todo");

  return (
    <section className="apollo-stage apollo-chat apollo-tutor">
      <motion.div ref={scrollRef} className="scroller" layoutScroll>
        <div className="folio">
          {!practice.finished && reached.length > 0 && (
            <ol className="apollo-tutor-steps" aria-label="Steps so far">
              {reached.map((s) => (
                <li key={s.index} aria-current={s.status === "current" ? "step" : undefined}>
                  <span>
                    {s.index}. {s.name}
                  </span>
                  <span className="t-label">{STEP_WORDS[s.status]}</span>
                </li>
              ))}
            </ol>
          )}
          <Transcript
            conversationKey={`apollo-tutor-${sessionId}`}
            status={waiting ? sentence.replaceAll("...", "…") : ""}
          >
            {rows}
          </Transcript>
          {recap && (
            <>
              {errorLine}
              <ApolloRecapPanel ref={recapRef} recap={recap} state={state} onBackToProblems={onBackToProblems} />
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
              <Composer
                ref={composerRef}
                draftStore={draftStore}
                onSend={(text) => {
                  // Cmd+Enter reaches here even while SEND is disabled.
                  if (!blocked && text.trim()) {
                    void send({ action: "answer", message: text.trim(), rev: practice.rev });
                  }
                }}
                placeholder="Answer, or ask about this step…"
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
