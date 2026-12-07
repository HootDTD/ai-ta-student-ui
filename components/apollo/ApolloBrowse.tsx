"use client";

// Standalone Apollo entry: courses → concepts → difficulty → problem picker. No Hoot transcript, no LLM
// inference — a deterministic browse over each course's teachable pool. Organised like the Hoot home: a
// sidebar (actions, courses, the current course's concepts) and card pages in the main column.

import { useCallback, useEffect, useLayoutEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { DUR, EASE } from "@/lib/motion";
import {
  ApolloApiError,
  ApolloClassOption,
  ApolloConceptSummary,
  ApolloDifficulty,
  ApolloProblemSummary,
  listConcepts,
  listMyClasses,
  listProblems,
  startSession,
} from "@/lib/apollo/api";
import { bandColorKey, bandLabel, resolveBand } from "@/lib/apollo/bands";
import ApolloErrorSurface from "./ApolloErrorSurface";
import ApolloSidebar from "./ApolloSidebar";
import MathMarkdown from "@/components/MathMarkdown";
import { Owl } from "@/components/owl/Owl";
import { Card, CardGrid } from "@/components/ui/Cards";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { sheetIsModal } from "@/components/ui/Sheet";
import { APOLLO_ONLY } from "@/lib/flags";
import { WaitLine } from "@/components/wait/WaitLine";
import ApolloTopBar from "./ApolloTopBar";

const DIFFICULTIES: ApolloDifficulty[] = ["intro", "standard", "hard"];
// Decides whether the "Show full problem" toggle exists. The clamp itself is
// CSS (2 lines), never a string slice.
const PREVIEW_CHARS = 180;
const DIFFICULTY_OPTIONS = DIFFICULTIES.map((d) => ({ value: d, label: d }));
// One view swap for the whole page: leave = fade, enter = short rise (shared with shell.css view-in).
const VIEW_SWAP = {
  initial: { opacity: 0, y: 6 },
  animate: { opacity: 1, y: 0, transition: { duration: DUR.view, ease: EASE.out } },
  exit: { opacity: 0, transition: { duration: DUR.swap * 0.75, ease: EASE.std } },
} as const;

interface Props {
  /** The course from `?class=`; null (bare `/apollo`) opens on the Courses page. */
  classId: number | null;
  onStarted: (sessionId: number) => void;
}

export default function ApolloBrowse({ classId, onStarted }: Props) {
  const router = useRouter();
  const [classes, setClasses] = useState<ApolloClassOption[] | null>(null);
  // The Courses page can be opened over a selected course (which stays current in the sidebar).
  const [coursesOpen, setCoursesOpen] = useState(false);
  const [concepts, setConcepts] = useState<ApolloConceptSummary[] | null>(null);
  const [conceptId, setConceptId] = useState<number | null>(null);
  const [difficulty, setDifficulty] = useState<ApolloDifficulty>("intro");
  const [problems, setProblems] = useState<ApolloProblemSummary[] | null>(null);
  const [error, setError] = useState<ApolloApiError | Error | null>(null);
  const [busy, setBusy] = useState(false);
  // Presentation only: which entry's link reads "Starting…".
  const [startingId, setStartingId] = useState<string | null>(null);
  // null until mounted: the sidebar starts open as the in-layout column (≥1200px) and closed as a sheet, and is
  // first rendered in that state so it never animates open on load.
  const [sidebarOpen, setSidebarOpen] = useState<boolean | null>(null);
  useLayoutEffect(() => { setSidebarOpen(!sheetIsModal()); }, []);
  // A selection closes the sidebar only while it is a modal sheet covering the page.
  const dismissSheet = useCallback(() => { if (sheetIsModal()) setSidebarOpen(false); }, []);
  const [expandedProblemIds, setExpandedProblemIds] = useState<Set<string>>(
    () => new Set(),
  );
  const [openFeedbackIds, setOpenFeedbackIds] = useState<Set<string>>(
    () => new Set(),
  );

  useEffect(() => {
    listMyClasses()
      .then(setClasses)
      .catch((e) => { setClasses([]); setError(e as Error); });
  }, []);

  useEffect(() => {
    // A course is a state boundary: nothing of the previous course's concept or problems carries over.
    // No auto-select: the course opens on its concept cards.
    setConcepts(null);
    setConceptId(null);
    setProblems(null);
    setCoursesOpen(false);
    if (classId === null) return;
    let cancelled = false;
    listConcepts(classId)
      .then((r) => { if (!cancelled) setConcepts(r.concepts); })
      .catch((e) => { if (!cancelled) setError(e as Error); });
    return () => { cancelled = true; };
  }, [classId]);

  useEffect(() => {
    if (classId === null || conceptId === null) return;
    setProblems(null);
    setExpandedProblemIds(new Set());
    setOpenFeedbackIds(new Set());
    listProblems(classId, conceptId, difficulty)
      .then((r) => setProblems(r.problems))
      .catch((e) => setError(e as Error));
  }, [classId, conceptId, difficulty]);

  const toggleProblem = useCallback((problemId: string) => {
    setExpandedProblemIds((current) => {
      const next = new Set(current);
      if (next.has(problemId)) {
        next.delete(problemId);
      } else {
        next.add(problemId);
      }
      return next;
    });
  }, []);

  const toggleFeedback = useCallback((problemId: string) => {
    setOpenFeedbackIds((current) => {
      const next = new Set(current);
      if (next.has(problemId)) {
        next.delete(problemId);
      } else {
        next.add(problemId);
      }
      return next;
    });
  }, []);

  const start = useCallback(
    async (problemId?: string) => {
      if (classId === null || conceptId === null) return;
      setBusy(true);
      setStartingId(problemId ?? null);
      setError(null);
      try {
        const res = await startSession(classId, conceptId, difficulty, problemId);
        onStarted(res.session_id);
      } catch (e) {
        setError(e as Error);
        setBusy(false);
      }
    },
    [classId, conceptId, difficulty, onStarted],
  );

  const concept =
    conceptId !== null
      ? (concepts ?? []).find((c) => c.concept_id === conceptId) ?? null
      : null;

  const course = classId !== null ? (classes ?? []).find((c) => c.id === classId) ?? null : null;
  const view: "courses" | "concepts" | "problems" =
    classId === null || coursesOpen ? "courses" : conceptId === null ? "concepts" : "problems";

  const openCourses = useCallback(() => {
    setCoursesOpen(true);
    dismissSheet();
  }, [dismissSheet]);
  // Sidebar row or course card. The current course just returns to its concepts.
  const selectClass = useCallback((id: number) => {
    if (id === classId) {
      setCoursesOpen(false);
      setConceptId(null);
    } else {
      router.push(`/apollo?class=${id}`);
    }
    dismissSheet();
  }, [classId, router, dismissSheet]);
  const selectConcept = useCallback((id: number) => {
    setConceptId(id);
    setCoursesOpen(false);
    dismissSheet();
  }, [dismissSheet]);
  const openConcepts = useCallback(() => {
    setConceptId(null);
    setCoursesOpen(false);
    dismissSheet();
  }, [dismissSheet]);

  // DESIGN 5.4: the loading line hands off to its list (line fades out, the
  // list rises in as one block), and every browse view switch is one fade.
  const listKey = problems === null ? "loading" : `${conceptId}-${difficulty}`;
  const pageView =
    view === "courses" ? (classes === null ? "courses-loading" : "courses")
      : view === "problems" ? "concept"
        : concepts === null ? "loading" : concepts.length === 0 ? "empty" : "welcome";
  const list = (
    <AnimatePresence mode="wait" initial={false}>
    <motion.div key={listKey} className="apollo-browse__view" {...VIEW_SWAP}>
      {problems === null && <WaitLine text="Loading problems…" />}
      {problems !== null && problems.length === 0 && (
        <p className="t-lead apollo-browse__empty">
          No {difficulty} problems for this concept yet — try another difficulty.
        </p>
      )}
      {problems !== null && problems.length > 0 && (
        <ol className="apollo-browse__list">
          {problems.map((p) => {
            const isLong = p.problem_text.length > PREVIEW_CHARS;
            const isExpanded = expandedProblemIds.has(p.id);
            // Best served result across this student's graded attempts.
            // No band and no score ⇒ the neutral "Tried" state; the letter is
            // never a fallback (spec §A.3).
            const band = p.grade ? resolveBand(p.grade) : null;
            // One token family per band — the map lives in `lib/apollo/bands.ts`.
            const colorKey = band ? bandColorKey(band) : null;
            const feedback = p.grade?.feedback?.trim() ? p.grade.feedback : null;
            const feedbackOpen = openFeedbackIds.has(p.id);
            const feedbackPanelId = `apollo-feedback-${p.id}`;
            const textId = `apollo-problem-${p.id}`;
            const starting = busy && startingId === p.id;

            return (
              <li key={p.id} className="apollo-browse__entry">
                {/* One line: the problem is the button (stretched over the whole line, so the row starts the
                    session); the result sits at the right end, above that target when it opens feedback. */}
                <div className="apollo-browse__line">
                  <button
                    type="button"
                    className="apollo-browse__open"
                    disabled={busy}
                    aria-busy={starting || undefined}
                    onClick={() => start(p.id)}
                  >
                    <span className="sr-only">Start teaching: </span>
                    <div
                      id={textId}
                      className="apollo-browse__text"
                      data-clamped={isLong && !isExpanded ? "true" : undefined}
                    >
                      <MathMarkdown kind="authored">{p.problem_text}</MathMarkdown>
                    </div>
                  </button>
                  {band && colorKey ? (
                    feedback ? (
                      <button
                        type="button"
                        className="chip apollo-browse__chip"
                        data-grade={colorKey}
                        aria-expanded={feedbackOpen}
                        aria-controls={feedbackPanelId}
                        aria-label={`Your best result for this problem: ${bandLabel(
                          band,
                        )}. ${feedbackOpen ? "Hide" : "Show"} your feedback.`}
                        title={`Your best result: ${bandLabel(
                          band,
                        )} — click for feedback`}
                        onClick={() => toggleFeedback(p.id)}
                      >
                        {bandLabel(band)}
                        <span className="apollo-browse__chev" aria-hidden="true">
                          {feedbackOpen ? "▴" : "▾"}
                        </span>
                      </button>
                    ) : (
                      <span
                        className="chip"
                        data-grade={colorKey}
                        aria-label={`Your best result for this problem: ${bandLabel(
                          band,
                        )}`}
                        title={`Your best result: ${bandLabel(band)}`}
                      >
                        {bandLabel(band)}
                      </span>
                    )
                  ) : p.attempted ? (
                    <span className="t-label">Tried</span>
                  ) : null}
                  {starting ? (
                    <span className="t-label apollo-browse__starting">Starting…</span>
                  ) : (
                    <span className="apollo-browse__arrow" aria-hidden="true">→</span>
                  )}
                </div>
                {isLong && (
                  <button
                    type="button"
                    className="link link--ui apollo-browse__more"
                    aria-expanded={isExpanded}
                    aria-controls={textId}
                    onClick={() => toggleProblem(p.id)}
                  >
                    {isExpanded ? "Show less" : "Show full problem"}
                  </button>
                )}
                {colorKey && feedback && feedbackOpen && (
                  <div
                    id={feedbackPanelId}
                    className="apollo-browse__feedback"
                    data-grade={colorKey}
                  >
                    <span className="t-label">Your feedback</span>
                    <div className="apollo-browse__feedback-body">
                      <MathMarkdown kind="model">{feedback}</MathMarkdown>
                    </div>
                  </div>
                )}
              </li>
            );
          })}
        </ol>
      )}
    </motion.div>
    </AnimatePresence>
  );

  return (
    <div className="shell apollo-browse">
      {sidebarOpen !== null && (
        <ApolloSidebar
          classes={classes}
          classId={classId}
          concepts={classId === null ? null : concepts}
          conceptId={conceptId}
          view={view}
          onOpenCourses={openCourses}
          onProgress={classId !== null ? () => router.push(`/apollo/progress?class=${classId}`) : undefined}
          onAskHoot={APOLLO_ONLY ? undefined : () => router.push("/")}
          onSelectClass={selectClass}
          onSelectConcept={selectConcept}
          onViewAllConcepts={openConcepts}
          open={sidebarOpen}
          onClose={() => setSidebarOpen(false)}
        />
      )}

      <div className="main">
        <ApolloTopBar
          classId={classId}
          hideClassSwitcher
          sidebarOpen={sidebarOpen ?? false}
          onToggleSidebar={() => setSidebarOpen((v) => !v)}
        />
        <div className="scroller">
          <div className="folio apollo-browse__page">
            <ApolloErrorSurface error={error} onDismiss={() => setError(null)} />

            <AnimatePresence mode="wait" initial={false}>
            <motion.div key={pageView} className="apollo-browse__view" {...VIEW_SWAP}>
            {view === "courses" && (
              <section className="apollo-browse__cards">
                <h1 className="t-display">Courses</h1>
                {classes === null && <WaitLine text="Loading courses…" />}
                {classes !== null && classes.length === 0 && error === null && (
                  <p className="t-lead apollo-browse__empty">
                    You are not enrolled in any courses yet. Ask your instructor for a join link.
                  </p>
                )}
                {classes !== null && classes.length > 0 && (
                  <CardGrid>
                    {classes.map((c) => (
                      <Card key={c.id} title={c.name} current={c.id === classId} onOpen={() => selectClass(c.id)} />
                    ))}
                  </CardGrid>
                )}
              </section>
            )}

            {view === "concepts" && concepts === null && error === null && (
              <WaitLine text="Loading concepts…" />
            )}

            {view === "concepts" && concepts !== null && concepts.length === 0 && (
              <p className="t-lead apollo-browse__empty">
                No teachable concepts in this course yet. Check back soon!
              </p>
            )}

            {view === "concepts" && concepts !== null && concepts.length > 0 && (
              <section className="apollo-browse__cards">
                <div className="apollo-browse__welcome">
                  <Owl pose="wave2" size="lg" />
                  <h1 className="t-display">What are we teaching today?</h1>
                  <p className="t-lead">
                    {course ? `Pick a concept from ${course.name}.` : "Pick a concept to get started."}
                  </p>
                </div>
                <CardGrid>
                  {concepts.map((c) => (
                    <Card
                      key={c.concept_id}
                      title={<MathMarkdown kind="authored">{c.display_name}</MathMarkdown>}
                      onOpen={() => selectConcept(c.concept_id)}
                    />
                  ))}
                </CardGrid>
              </section>
            )}

            {view === "problems" && (
              <section className="apollo-browse__concept">
                <button type="button" className="link link--chrome apollo-browse__back" onClick={openConcepts}>
                  ← {course ? course.name : "Concepts"}
                </button>
                {concept && (
                  <h1 className="t-display apollo-browse__title">
                    <MathMarkdown kind="authored">{concept.display_name}</MathMarkdown>
                  </h1>
                )}
                <div className="apollo-browse__picker">
                  <SegmentedControl
                    label="Difficulty"
                    options={DIFFICULTY_OPTIONS}
                    value={difficulty}
                    onChange={setDifficulty}
                  >
                    {list}
                  </SegmentedControl>
                  <button
                    type="button"
                    className="link link--ui apollo-browse__surprise"
                    disabled={busy}
                    aria-busy={(busy && startingId === null) || undefined}
                    onClick={() => start()}
                  >
                    Surprise me
                  </button>
                </div>
              </section>
            )}
            </motion.div>
            </AnimatePresence>
          </div>
        </div>
      </div>
    </div>
  );
}
