"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";

import MathMarkdown from "@/components/MathMarkdown";
import { Composer, type ComposerHandle } from "@/components/chat/Composer";
import { Transcript } from "@/components/chat/Transcript";
import { Turn } from "@/components/chat/Turn";
import { ApolloApiError, finishTeaching } from "@/lib/apollo/api";
import { sendExamMessage } from "@/lib/apollo/examApi";
import { pickerHref } from "@/lib/apollo/pickerLink";
import type { ApolloStageViewProps, ExamReport } from "@/lib/apollo/stages";
import ApolloErrorSurface from "./ApolloErrorSurface";
import ApolloGradingProgress, { EXAM_GRADING_STAGES } from "./ApolloGradingProgress";
import ApolloReportPanel from "./ApolloReportPanel";

const POLL_MS = 4000;
const UNSENT_TEXT = "The text in the box has not been sent yet. Send it or clear it, then submit.";

type SentMessage = Awaited<ReturnType<typeof sendExamMessage>>["message"];

export default function ApolloExamView({
  sessionId,
  state,
  reload,
  startStage,
  onEnd,
  onBackToProblems,
  onHasConversation,
  onProgressChanged,
  busy,
  error: pageError,
  onDismissError,
}: ApolloStageViewProps) {
  const router = useRouter();
  const [sent, setSent] = useState<SentMessage[]>([]);
  const [sending, setSending] = useState(false);
  // True while this view's own POST /done is in flight.
  const [calling, setCalling] = useState(false);
  // The server said another request is grading; true until the snapshot has been re-read.
  const [elsewhere, setElsewhere] = useState(false);
  const [submitted, setSubmitted] = useState<ExamReport | null>(null);
  const [replayAnswered, setReplayAnswered] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  const replayAsked = useRef(false);
  const composerRef = useRef<ComposerHandle | null>(null);
  // Outlives the composer, which is unmounted while grading, so a failed grade keeps the draft.
  const draftStore = useRef("");
  const scrollRef = useRef<HTMLDivElement | null>(null);

  const exam = state.exam?.state ?? "writing";
  const report = submitted ?? state.report ?? null;
  const stored = state.messages.filter((m) => m.role === "student");
  const messages = [...stored, ...sent.filter((m) => !stored.some((s) => s.id === m.id))];
  const polling = !calling && !report && (exam === "grading" || elsewhere);
  const waiting = calling || polling || (exam === "graded" && !report && !replayAnswered);
  const hasConversation = messages.length > 0 || report !== null;

  useEffect(() => onHasConversation(hasConversation), [hasConversation, onHasConversation]);

  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages.length]);

  const grade = useCallback(async () => {
    setCalling(true);
    setError(null);
    try {
      setSubmitted(await finishTeaching(sessionId));
    } catch (e) {
      // `grading_in_progress` is not in the client's code union.
      const code: string = e instanceof ApolloApiError ? e.errorCode : "";
      if (code === "grading_in_progress") {
        setElsewhere(true);
      } else {
        setError(e as Error);
        // Never resubmit: the snapshot says whether the grade landed or the attempt is still open.
        await reload().catch(setError);
      }
    } finally {
      setCalling(false);
    }
  }, [sessionId, reload]);

  // A grade can arrive from the Done response or from a polled snapshot.
  const graded = report !== null;
  useEffect(() => {
    if (graded) onProgressChanged();
  }, [graded, onProgressChanged]);

  // A graded snapshot without its report: one Done replays the stored grade.
  useEffect(() => {
    if (exam !== "graded" || report || calling || replayAsked.current) return;
    replayAsked.current = true;
    void grade().finally(() => setReplayAnswered(true));
  }, [exam, report, calling, grade]);

  useEffect(() => {
    if (!polling) return;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;
    const next = () => {
      timer = setTimeout(async () => {
        try {
          await reload();
          if (stopped) return;
          setElsewhere(false);
          setError(null);
        } catch (e) {
          if (stopped) return;
          setError(e as Error);
        }
        next();
      }, POLL_MS);
    };
    next();
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [polling, reload]);

  async function send(draft: string) {
    if (!draft.trim()) return;
    setSending(true);
    setError(null);
    onDismissError();
    try {
      const { message } = await sendExamMessage(sessionId, draft);
      setSent((current) => [...current, message]);
      composerRef.current?.clear();
      draftStore.current = "";
    } catch (e) {
      setError(e as Error);
    } finally {
      setSending(false);
    }
  }

  function submit() {
    if (draftStore.current.trim()) {
      setError(new Error(UNSENT_TEXT));
      return;
    }
    onDismissError();
    void grade();
  }

  const errorLine = (
    <ApolloErrorSurface
      compact
      error={error ?? pageError}
      onDismiss={() => {
        setError(null);
        onDismissError();
      }}
    />
  );

  if (report) {
    return (
      <>
        <div className="apollo-stage-error">
          <div className="folio">{errorLine}</div>
        </div>
        <div className="apollo-stage apollo-report-view">
          <div className="scroller">
            <div className="folio apollo-page">
              <ApolloReportPanel
                label="Exam grade"
                report={report}
                onRetry={() => {
                  if (state.problem) void startStage(5, state.problem.id);
                }}
                onEnd={onEnd}
                // A stage 5 start needs a problem, so the next one is picked in the picker.
                onNext={() =>
                  router.push(
                    pickerHref({
                      classId: state.search_space_id,
                      conceptId: state.concept_id,
                      stage: 5,
                      difficulty: state.problem?.difficulty,
                    }),
                  )
                }
                busy={busy}
              />
            </div>
          </div>
        </div>
      </>
    );
  }

  // Nothing more can be written: the session is closed, or the replay above failed.
  if (!waiting && (state.closed || exam === "graded")) {
    return (
      <div className="apollo-stage-view">
        <div className="scroller">
          <div className="folio apollo-page-note">
            {errorLine}
            <p className="t-lead">{state.closed?.reason ?? "Your report couldn't be loaded."}</p>
            <div className="actions">
              <button type="button" className="btn btn--sm" onClick={onBackToProblems}>
                Back to problems
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <section className="apollo-stage apollo-exam">
      <div ref={scrollRef} className="scroller">
        <div className="folio">
          <p className="t-lead apollo-exam__intro">
            Write one complete explanation, in one message or several. Nothing is answered until you submit.
          </p>
          <Transcript conversationKey={`apollo-exam-${sessionId}`} status="">
            {messages.map((m) => (
              <Turn key={m.id} speaker="student" label="You">
                <MathMarkdown kind="plain">{m.content}</MathMarkdown>
                <p className="t-small apollo-exam__receipt">Received.</p>
              </Turn>
            ))}
          </Transcript>
        </div>
      </div>
      <div className="dock apollo-dock">
        <div className="folio apollo-dock__inner">
          <div className="apollo-error-slot">{errorLine}</div>
          {waiting ? (
            <ApolloGradingProgress stages={EXAM_GRADING_STAGES} />
          ) : (
            <div className="apollo-dock__compose">
              <Composer
                ref={composerRef}
                draftStore={draftStore}
                onSend={(text) => void send(text)}
                placeholder="Write your explanation…"
                busy={sending}
                inputDisabled={sending}
                sendLabel={sending ? "Sending…" : "Send"}
              />
              <div className="apollo-finish__row">
                <button
                  type="button"
                  className="link link--chrome apollo-finish__done"
                  disabled={messages.length === 0 || sending}
                  onClick={submit}
                >
                  Submit for grading
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
