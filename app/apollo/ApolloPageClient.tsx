"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";

import {
  ApolloApiError,
  endSession,
  finishTeaching,
  getSessionState,
  getStudentProgressDetailed,
  nextProblem,
  restartProblem,
  retryProblem,
  type ApolloDifficulty,
  type ApolloSessionState,
  type CoveredTopic,
  type DoneResponse,
  type StudentProgress,
} from "@/lib/apollo/api";
import {
  STAGE_NAMES,
  endedSentence,
  sessionStage,
  showsEndedView,
  type ApolloStage,
} from "@/lib/apollo/stages";
import { startStageFromSnapshot } from "@/lib/apollo/stageStart";
import ApolloBrowse from "@/components/apollo/ApolloBrowse";
import { pickerHref, pickerTarget } from "@/lib/apollo/pickerLink";
import ApolloChat, { readGradedCoverage } from "@/components/apollo/ApolloChat";
import ApolloCoverageCelebrations, {
  type CoverageCelebration,
} from "@/components/apollo/ApolloCoverageCelebrations";
import ApolloErrorSurface from "@/components/apollo/ApolloErrorSurface";
import ApolloLadderView from "@/components/apollo/ApolloLadderView";
import ApolloProblemPanel, { type ProblemPanelHandle } from "@/components/apollo/ApolloProblemPanel";
import ApolloReportPanel from "@/components/apollo/ApolloReportPanel";
import ApolloTopBar from "@/components/apollo/ApolloTopBar";
import { APOLLO_ONLY } from "@/lib/flags";
import { AnimatePresence, motion } from "framer-motion";
import { WaitLine } from "@/components/wait/WaitLine";
import { Owl } from "@/components/owl/Owl";
import { CELEBRATION_MS, DUR } from "@/lib/motion";

// "integration_by_parts" → "Integration by parts" (display only).
function humanize(slug: string | undefined | null): string {
  if (!slug) return "";
  const words = slug.replace(/[_-]+/g, " ").trim();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

// The shell every session state renders in (DESIGN.md 4): a definite 100dvh
// grid so the dock is pinned by the grid, not by position.
// Every session branch (loading, ended, live) renders through this one shell,
// so React keeps the frame and the top bar mounted across the hand-off. The
// loading line lives in an overlay layer that fades out while the session
// content rises in beneath it: one movement, no cut-then-rise (DESIGN.md 5.4).
function SessionShell({
  children,
  loading = null,
  level,
  after = null,
}: {
  children: React.ReactNode;
  loading?: React.ReactNode;
  level?: number;
  after?: React.ReactNode;
}) {
  const shellRef = useRef<HTMLDivElement>(null);
  // Where the keyboard only covers the page (iOS), the shell follows the visible height instead.
  useEffect(() => {
    const view = window.visualViewport;
    const shell = shellRef.current;
    if (!view || !shell || !window.matchMedia("(pointer: coarse)").matches) return;
    const fit = () => {
      // Pinch zoom shrinks the visual viewport too, and must not shrink the layout.
      if (view.scale > 1.01 || Math.round(view.height) >= window.innerHeight) shell.style.removeProperty("--apollo-h");
      else shell.style.setProperty("--apollo-h", `${view.height}px`);
    };
    fit();
    view.addEventListener("resize", fit);
    return () => view.removeEventListener("resize", fit);
  }, []);
  return (
    <div ref={shellRef} className="shell apollo-session">
      <div className="main apollo-main" data-apollo-level={level}>
        {children}
        <AnimatePresence initial={false}>
          {loading ? (
            <motion.div
              key="loading"
              className="apollo-loading-layer"
              exit={{ opacity: 0 }}
              transition={{ duration: DUR.swap }}
            >
              <div className="folio apollo-page-note">{loading}</div>
            </motion.div>
          ) : null}
        </AnimatePresence>
      </div>
      {after}
    </div>
  );
}

export default function ApolloPageClient() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const sessionId = Number(searchParams.get("session"));
  const classId = Number(searchParams.get("class"));

  const [state, setState] = useState<ApolloSessionState | null>(null);
  const [loadedSessionId, setLoadedSessionId] = useState<number | null>(null);
  const [report, setReport] = useState<DoneResponse | null>(null);
  const [progress, setProgress] = useState<StudentProgress | null>(null);
  const [error, setError] = useState<ApolloApiError | Error | null>(null);
  const [busy, setBusy] = useState(false);
  // Narrower than `busy`: true only while a Done grade is in flight. `busy` is
  // also raised by "Start over" (reachable with the chat on screen), and the
  // chat's staged grading panel must not appear for that.
  const [grading, setGrading] = useState(false);
  const [celebrations, setCelebrations] = useState<CoverageCelebration[]>([]);
  // The lasting checklist: every covered topic stays here for the whole
  // attempt, one row per concept. `celebrations` is only the transient pop.
  const [coveredTopics, setCoveredTopics] = useState<CoverageCelebration[]>([]);
  // Remount key for ApolloChat. Retry/next/restart all start a fresh attempt
  // server-side, but "Start over" is reachable without a report on screen, so
  // the chat element keeps its position and React preserves its internal state
  // (transcript, P2.2 coverage meter) across the swap. Bumping this on every
  // fresh-attempt path forces the chat to re-seed from the reloaded session.
  const [attemptNonce, setAttemptNonce] = useState(0);
  const seenCoveredRef = useRef(new Set<string>());
  const seenCoveredNamesRef = useRef(new Set<string>());
  const celebrationIdRef = useRef(0);
  const celebrationTimersRef = useRef<ReturnType<typeof setTimeout>[]>([]);
  // Presentation only: the narrow-screen problem gets out of the way of every student action in
  // the conversation, and of an arriving report.
  const problemRef = useRef<ProblemPanelHandle>(null);
  const closeProblem = useCallback(() => problemRef.current?.close(), []);
  useEffect(() => {
    if (report) queueMicrotask(closeProblem);   // close() cannot flush from inside an effect
  }, [report, closeProblem]);

  useEffect(() => {
    return () => celebrationTimersRef.current.forEach(clearTimeout);
  }, []);

  // What is open now, so a late answer for an earlier session or class is dropped.
  const openSessionRef = useRef(sessionId);
  const openClassRef = useRef(classId);
  useEffect(() => {
    openSessionRef.current = sessionId;
    openClassRef.current = classId;
    return () => {
      openSessionRef.current = 0;
      openClassRef.current = 0;
    };
  }, [sessionId, classId]);

  // Stable identities: stage views may list these in effect dependencies.
  const reload = useCallback(async () => {
    const fresh = await getSessionState(sessionId);
    if (openSessionRef.current === sessionId) setState(fresh);
  }, [sessionId]);

  const refreshProgress = useCallback(() => {
    if (!classId) return;
    getStudentProgressDetailed(classId)
      .then((next) => {
        if (openClassRef.current === classId) setProgress(next);
      })
      .catch(() => {});
  }, [classId]);

  function handleCoverageSnapshot(topics: CoveredTopic[]) {
    const next: CoverageCelebration[] = [];
    for (const topic of topics) {
      if (seenCoveredRef.current.has(topic.node_id)) continue;
      seenCoveredRef.current.add(topic.node_id);
      // Belt-and-suspenders dedup: never show two rows with the same label,
      // even if the tally reports two distinct nodes under one display name.
      const nameKey = topic.display_name.trim().toLowerCase();
      if (!nameKey || seenCoveredNamesRef.current.has(nameKey)) continue;
      seenCoveredNamesRef.current.add(nameKey);
      next.push({
        eventId: ++celebrationIdRef.current,
        displayName: topic.display_name,
      });
    }
    if (!next.length) return;

    // Persist each new topic in the lasting checklist AND fire its transient
    // pop. The pop clears after 3.6s; the checklist row stays for the attempt.
    setCoveredTopics((current) => [...current, ...next]);
    setCelebrations((current) => [...current, ...next]);
    const eventIds = new Set(next.map((item) => item.eventId));
    const timer = setTimeout(() => {
      setCelebrations((current) =>
        current.filter((item) => !eventIds.has(item.eventId)),
      );
      celebrationTimersRef.current = celebrationTimersRef.current.filter(
        (item) => item !== timer,
      );
    }, CELEBRATION_MS);
    celebrationTimersRef.current.push(timer);
  }

  useEffect(() => {
    if (!sessionId) return;

    let cancelled = false;
    setState(null);
    setLoadedSessionId(null);
    setReport(null);
    setProgress(null);
    setError(null);
    setBusy(false);
    setGrading(false);
    setCelebrations([]);
    setCoveredTopics([]);
    seenCoveredRef.current.clear();
    seenCoveredNamesRef.current.clear();
    celebrationTimersRef.current.forEach(clearTimeout);
    celebrationTimersRef.current = [];

    // Both requests are fired here, in PARALLEL. They used to be a waterfall
    // (progress was requested inside the session-state `.then`), which cost a
    // full extra round-trip of session-open latency for no reason: the two
    // endpoints are independent and neither reads the other's result.
    //
    // Deliberately NOT `Promise.all`: each request keeps its own handler, so
    // one failing can never mask or short-circuit the other's handling — the
    // session state still surfaces its error, and progress still fails silent.
    const sessionRequest = getSessionState(sessionId);
    // Progress feeds the greeting + avatar level. Non-blocking; errors fall
    // back silently (greeting renders level 1 defaults). Course-scoped
    // endpoint — skipped entirely without a class id, as before.
    const progressRequest = classId
      ? getStudentProgressDetailed(classId)
      : null;

    sessionRequest
      .then((s) => {
        if (cancelled) return;
        setState(s);
        setLoadedSessionId(sessionId);
      })
      .catch((e) => {
        if (!cancelled) setError(e as Error);
      });

    progressRequest
      ?.then((nextProgress) => {
        if (!cancelled) setProgress(nextProgress);
      })
      .catch(() => {
        if (!cancelled) setProgress(null);
      });

    return () => {
      cancelled = true;
    };
  }, [sessionId, classId]);

  // After any Done event, refresh progress so the greeting/avatar update
  // on a level-up without requiring a page reload.
  useEffect(() => {
    if (!report || !classId) return;
    getStudentProgressDetailed(classId)
      .then(setProgress)
      .catch(() => {});
  }, [report, classId]);

  async function handleDone() {
    if (!sessionId) return;
    setBusy(true);
    setGrading(true);
    setError(null);
    try {
      const r = await finishTeaching(sessionId);
      setReport(r);
    } catch (e) {
      setError(e as Error);
    } finally {
      setBusy(false);
      setGrading(false);
    }
  }

  async function handleRetry() {
    if (!sessionId) return;
    setBusy(true);
    setError(null);
    try {
      await retryProblem(sessionId);
      const fresh = await getSessionState(sessionId);
      setState(fresh);
      // Retry starts a fresh attempt server-side.
      setReport(null);
      setCelebrations([]);
      setCoveredTopics([]);
      setAttemptNonce((n) => n + 1);
      seenCoveredRef.current.clear();
      seenCoveredNamesRef.current.clear();
      celebrationTimersRef.current.forEach(clearTimeout);
      celebrationTimersRef.current = [];
    } catch (e) {
      setError(e as Error);
    } finally {
      setBusy(false);
    }
  }

  async function handleNext() {
    if (!sessionId) return;
    setBusy(true);
    setError(null);
    try {
      const difficulty = (state?.problem?.difficulty ??
        "intro") as ApolloDifficulty;
      await nextProblem(sessionId, difficulty);
      const fresh = await getSessionState(sessionId);
      setState(fresh);
      // Retry is a new attempt with no prior-attempt UI state.
      setReport(null);
      setCelebrations([]);
      setCoveredTopics([]);
      setAttemptNonce((n) => n + 1);
      seenCoveredRef.current.clear();
      seenCoveredNamesRef.current.clear();
      celebrationTimersRef.current.forEach(clearTimeout);
      celebrationTimersRef.current = [];
    } catch (e) {
      setError(e as Error);
    } finally {
      setBusy(false);
    }
  }

  async function handleRestart() {
    if (!sessionId) return;
    if (
      !window.confirm(
        "Start this problem over? Apollo forgets everything you taught it for this attempt.",
      )
    ) {
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await restartProblem(sessionId);
      const fresh = await getSessionState(sessionId);
      setState(fresh);
      setReport(null);
      setCelebrations([]);
      setCoveredTopics([]);
      setAttemptNonce((n) => n + 1);
      seenCoveredRef.current.clear();
      seenCoveredNamesRef.current.clear();
      celebrationTimersRef.current.forEach(clearTimeout);
      celebrationTimersRef.current = [];
    } catch (e) {
      setError(e as Error);
    } finally {
      setBusy(false);
    }
  }

  async function startStage(stage: ApolloStage, problemId?: string) {
    if (!state) return;
    setBusy(true);
    setError(null);
    try {
      const id = await startStageFromSnapshot(state, stage, problemId);
      // `busy` stays up until the load effect resets it for the new session.
      if (openSessionRef.current === sessionId) {
        router.replace(`/apollo?session=${id}&class=${classId}`);
      }
    } catch (e) {
      if (openSessionRef.current !== sessionId) return;
      setError(e as Error);
      setBusy(false);
    }
  }

  async function handleEnd() {
    if (!sessionId) return;
    setBusy(true);
    try {
      await endSession(sessionId);
      // Close the loop: land back on the course's problem browse. Without
      // a class id (old deep link) fall back to the ended-session view.
      if (classId) {
        router.push(`/apollo?class=${classId}`);
        return;
      }
      setReport(null);
      const fresh = await getSessionState(sessionId);
      setState(fresh);
    } catch (e) {
      setError(e as Error);
    } finally {
      setBusy(false);
    }
  }

  if (!sessionId) {
    // No course in the URL: the browse opens on its Courses page (courses → concepts → problems).
    return (
      <ApolloBrowse
        classId={classId || null}
        target={pickerTarget(searchParams)}
        onStarted={(sid) =>
          router.replace(`/apollo?session=${sid}&class=${classId}`)
        }
      />
    );
  }

  if (!state || loadedSessionId !== sessionId) {
    return (
      // DESIGN.md 6.4: the one loading idiom — a WaitLine without a trail,
      // owl flying beside the sentence, where content will be. It sits in
      // SessionShell's overlay layer so it can fade out over the arriving
      // session instead of being cut.
      <SessionShell
        loading={error ? null : <WaitLine text="Loading session…" />}
      >
        <ApolloTopBar
          classId={classId}
          onBack={() => router.push(`/apollo?class=${classId}`)}
          backLabel="Back to problems"
          maxWidthClassName="max-w-4xl"
        />
        <div className="scroller apollo-main__body" aria-busy={!error}>
          {error ? (
            <div className="folio apollo-page-note">
              <ApolloErrorSurface
                error={error}
                onDismiss={() => setError(null)}
              />
              {classId ? (
                <div className="actions">
                  <button
                    type="button"
                    className="btn btn--sm"
                    onClick={() => router.push(`/apollo?class=${classId}`)}
                  >
                    Back to problems
                  </button>
                </div>
              ) : null}
            </div>
          ) : null}
        </div>
      </SessionShell>
    );
  }

  // This concept's problem list, not the course's concept cards.
  const problemsHref = pickerHref({
    classId,
    conceptId: state.concept_id,
    stage: state.stage,
    difficulty: state.problem?.difficulty,
  });

  if (showsEndedView(state)) {
    return (
      <SessionShell>
        <ApolloTopBar
          classId={classId}
          onBack={() => router.push(problemsHref)}
          backLabel="Back to problems"
          maxWidthClassName="max-w-4xl"
        />
        <div className="scroller apollo-main__body">
          <div className="folio apollo-page-note apollo-ended">
            <Owl pose="sleep" size="md" />
            <h1 className="t-h2">Session ended</h1>
            <p className="t-lead">{endedSentence(state)}</p>
            <div className="actions">
              {classId ? (
                <button
                  type="button"
                  className="btn btn--sm"
                  onClick={() => router.push(`/apollo?class=${classId}`)}
                >
                  Browse more problems
                </button>
              ) : (
                <button
                  type="button"
                  className="btn btn--sm"
                  onClick={() => router.push(APOLLO_ONLY ? "/apollo" : "/")}
                >
                  {APOLLO_ONLY ? "Browse problems" : "Return to Hoot"}
                </button>
              )}
            </div>
          </div>
        </div>
      </SessionShell>
    );
  }

  const stage = sessionStage(state);
  const teachApollo = stage === 4;
  const levelForAvatar = progress?.level ?? 1;
  // The level comes first: a narrow bar cuts the end off.
  const runningHead = [
    teachApollo ? "" : STAGE_NAMES[stage],
    humanize(state.problem?.concept_id ?? state.concept_cluster_id),
    humanize(state.problem?.difficulty),
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <SessionShell
      level={levelForAvatar}
      after={
        teachApollo ? (
          <ApolloCoverageCelebrations
            celebrating={celebrations}
            covered={coveredTopics}
          />
        ) : null
      }
    >
      <ApolloTopBar
        classId={classId}
        onBack={() => router.push(problemsHref)}
        backLabel="Back to problems"
        maxWidthClassName="max-w-3xl"
        runningHead={runningHead}
        mobileActions={
          report || !teachApollo
            ? []
            : [
                {
                  id: "restart",
                  label: "Start over",
                  onSelect: () => void handleRestart(),
                },
              ]
        }
        actions={
          <>
            {!report && teachApollo && (
              <button
                type="button"
                className="t-nav topbar__desktop"
                disabled={busy}
                onClick={() => void handleRestart()}
              >
                Start over
              </button>
            )}
          </>
        }
      />
      <ApolloProblemPanel problem={state.problem} ref={problemRef} />
      <div className="apollo-stage-wrap">
        <ApolloLadderView
          stage={stage}
          sessionId={sessionId}
          state={state}
          reload={reload}
          startStage={startStage}
          onEnd={() => void handleEnd()}
          onBackToProblems={() => router.push(problemsHref)}
          onConversationAction={closeProblem}
          onProgressChanged={refreshProgress}
          busy={busy}
          error={error}
          onDismissError={() => setError(null)}
        >
          {/* With the chat up, a page-level failure shows in the chat's own small
              error line. The report has no dock, so there it floats over the top
              of the stage. Either way no row is added and nothing moves. */}
          {report && (
            <div className="apollo-stage-error">
              <div className="folio">
                <ApolloErrorSurface compact error={error} onDismiss={() => setError(null)} />
              </div>
            </div>
          )}
          {/* Chat ⇄ report (DESIGN.md 6.3 hand-off, 5.4): both views share
                one grid cell, so the leaving view fades out while the entering
                one fades in, with no single-frame swap. `attemptNonce` still
                keys ApolloChat, so a retry/next/restart remounts it exactly as
                before. */}
          <AnimatePresence initial={false}>
            {report ? (
              <motion.div
                key={`report-${attemptNonce}`}
                className="apollo-stage apollo-report-view"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: DUR.swap }}
              >
                <div className="scroller">
                  <div className="folio apollo-page">
                    <ApolloReportPanel
                      report={report}
                      onRetry={handleRetry}
                      onEnd={handleEnd}
                      onNext={handleNext}
                      busy={busy}
                    />
                  </div>
                </div>
              </motion.div>
            ) : (
              <motion.div
                key={`chat-${attemptNonce}`}
                className="apollo-stage-view"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: DUR.swap }}
              >
                <ApolloChat
                  key={attemptNonce}
                  sessionId={sessionId}
                  courseId={state.search_space_id}
                  askHootAvailable={state.ask_hoot_available ?? false}
                  initialMessages={state.messages.map((m) => ({
                    role: m.role,
                    content: m.content,
                    intent: m.intent,
                    aside: m.aside,
                  }))}
                  onCoverageSnapshot={handleCoverageSnapshot}
                  // P2.2: seed the coverage meter / Done guard from the session
                  // snapshot so a reload or a resume mid-attempt doesn't quietly
                  // un-guard Done. Same acceptance rules as the chat response; a
                  // snapshot without the counts reads as "no meter yet".
                  initialCoverage={readGradedCoverage(state)}
                  onDoneClicked={handleDone}
                  onDoneFromChat={(result) => setReport(result)}
                  disabled={busy}
                  grading={grading}
                  onConversationAction={closeProblem}
                  pageError={error}
                  onDismissPageError={() => setError(null)}
                />
              </motion.div>
            )}
          </AnimatePresence>
        </ApolloLadderView>
      </div>
    </SessionShell>
  );
}
