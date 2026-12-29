"use client";

// Standalone Apollo entry: courses → concepts → difficulty → problem picker. No Hoot transcript, no LLM
// inference — a deterministic browse over each course's teachable pool. Organised like the Hoot home: a
// sidebar (actions, courses, the current course's concepts) and card pages in the main column.

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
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
import type { ApolloStage, StagePicker } from "@/lib/apollo/stages";
import { emptyNotice, openElsewhere, pickLevel, problemRows } from "@/lib/apollo/problemLevels";
import type { PickerTarget } from "@/lib/apollo/pickerLink";
import { bandColorKey, bandLabel, resolveBand } from "@/lib/apollo/bands";
import { focusHeading } from "@/lib/focusHeading";
import ApolloErrorSurface from "./ApolloErrorSurface";
import ApolloLadderPicker from "./ApolloLadderPicker";
import ApolloProblemLevels, { FeedbackPanel, MoreButton, PREVIEW_CHARS } from "./ApolloProblemLevels";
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
const DIFFICULTY_OPTIONS = DIFFICULTIES.map((d) => ({ value: d, label: d }));
// A start refused with one of these means the list on screen is out of date.
const STALE_LIST_CODES: readonly string[] = [
  "stages_not_enabled",
  "stage_not_available",
  "problem_already_practiced",
  "step_script_unavailable",
  "problem_not_found",
  "no_matching_concept",
];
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
  /** The concept, difficulty and stage a link asked for; read on mount only. */
  target?: PickerTarget | null;
}

/** sessionStorage can be refused (private modes, blocked storage): the slider then just starts from the suggestion. */
function readSession(key: string) {
  try { return window.sessionStorage.getItem(key); } catch { return null; }
}
function writeSession(key: string, value: string) {
  try { window.sessionStorage.setItem(key, value); } catch { /* not kept */ }
}

export default function ApolloBrowse({ classId, onStarted, target }: Props) {
  const router = useRouter();
  // Cleared by the first problem list, so the link applies once.
  const targetRef = useRef(target);
  // A link lands on the problems, not on the top of the page.
  const landOnList = useRef(false);
  const promptRef = useCallback((node: HTMLHeadingElement | null) => {
    if (!node || !landOnList.current) return;
    landOnList.current = false;
    focusHeading(node);
    node.parentElement?.scrollIntoView({ block: "nearest" });
  }, []);
  // The course of the latest problem list, and whether it carried stages. A link with a stage comes from a staged course.
  const [latestList, setLatestList] = useState(target?.stage ? { course: classId, staged: true } : null);
  const [classes, setClasses] = useState<ApolloClassOption[] | null>(null);
  // The Courses page can be opened over a selected course (which stays current in the sidebar).
  const [coursesOpen, setCoursesOpen] = useState(false);
  const [concepts, setConcepts] = useState<ApolloConceptSummary[] | null>(null);
  const [conceptId, setConceptId] = useState<number | null>(null);
  const [difficulty, setDifficulty] = useState<ApolloDifficulty>("intro");
  const [problems, setProblems] = useState<ApolloProblemSummary[] | null>(null);
  // Null for a course with stages off. `linked` is the level a link asked for, kept while its concept is selected.
  const [ladder, setLadder] = useState<{ picker: StagePicker; linked?: ApolloStage } | null>(null);
  // The level the student set the slider to. It outlives the concept and the difficulty: their choice, not the list's.
  const [chosen, setChosen] = useState<ApolloStage | null>(null);
  // Kept for the tab, per course, so coming back from a session finds the slider where it was left.
  useEffect(() => {
    if (classId === null) return;
    const kept = Number(readSession(`apollo-level-${classId}`));
    setChosen(kept >= 1 && kept <= 5 ? (kept as ApolloStage) : null);
  }, [classId]);
  const chooseLevel = useCallback((stage: ApolloStage) => {
    setChosen(stage);
    if (classId !== null) writeSession(`apollo-level-${classId}`, String(stage));
  }, [classId]);
  const [reloads, setReloads] = useState(0);
  const pickerRef = useRef<HTMLDivElement>(null);
  const scrollerRef = useRef<HTMLDivElement>(null);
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
      .then((r) => {
        if (cancelled) return;
        setConcepts(r.concepts);
        const linked = targetRef.current;
        if (!linked) return;
        if (!r.concepts.some((c) => c.concept_id === linked.conceptId)) {
          targetRef.current = null;
          return;
        }
        setConceptId(linked.conceptId);
        if (linked.difficulty) setDifficulty(linked.difficulty);
      })
      .catch((e) => { if (!cancelled) setError(e as Error); });
    return () => { cancelled = true; };
  }, [classId]);

  useEffect(() => { setLadder(null); }, [classId, conceptId]);

  useEffect(() => {
    if (classId === null || conceptId === null) return;
    setProblems(null);
    setExpandedProblemIds(new Set());
    setOpenFeedbackIds(new Set());
    let cancelled = false;
    listProblems(classId, conceptId, difficulty)
      .then(({ problems, stages }) => {
        if (cancelled) return;
        const linked = targetRef.current?.conceptId === conceptId ? targetRef.current.stage : undefined;
        landOnList.current = targetRef.current?.conceptId === conceptId;
        targetRef.current = null;
        setProblems(problems);
        setLatestList({ course: classId, staged: !!stages });
        setLadder((current) => (stages ? { picker: stages, linked: current?.linked ?? linked } : null));
      })
      .catch((e) => { if (!cancelled) setError(e as Error); });
    return () => { cancelled = true; };
  }, [classId, conceptId, difficulty, reloads]);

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
    async (problemId?: string, stage?: ApolloStage) => {
      if (classId === null || conceptId === null) return;
      setBusy(true);
      setStartingId(problemId ?? null);
      setError(null);
      try {
        const res = await startSession(classId, conceptId, difficulty, problemId, stage);
        onStarted(res.session_id);
      } catch (e) {
        setBusy(false);
        if (!(e instanceof ApolloApiError) || !STALE_LIST_CODES.includes(e.errorCode)) return setError(e as Error);
        // A concept whose last problem was pulled answers no_matching_concept, whose own copy is about Hoot.
        setError(e.errorCode === "no_matching_concept" ? new ApolloApiError(e.message, "problem_not_found", e.status) : e);
        setReloads((n) => n + 1);
        // The notice is at the top of the page, and the row that failed may be far below it.
        scrollerRef.current?.scrollTo({ top: 0 });
      }
    },
    [classId, conceptId, difficulty, onStarted],
  );
  const listedHere = latestList?.course === classId ? latestList : null;
  const picker = ladder?.picker;
  const level = picker ? pickLevel(picker, chosen, ladder.linked) : null;
  const levelRows =
    problems && picker && level && conceptId !== null ? problemRows(problems, picker, { conceptId, level }) : null;
  const away =
    levelRows && picker && conceptId !== null
      ? openElsewhere(levelRows, picker, { concepts: concepts ?? [], conceptId, difficulty })
      : null;
  const notice = levelRows?.length === 0 && picker ? emptyNotice(picker, difficulty) : null;
  const count = (levelRows ?? problems)?.length ?? 0;

  // The link that asked for another difficulty goes away with its panel, so focus moves to that tab.
  const seeDifficulty = (d: ApolloDifficulty) => {
    pickerRef.current?.querySelectorAll<HTMLElement>('[role="tab"]')[DIFFICULTIES.indexOf(d)]?.focus();
    setDifficulty(d);
  };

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
      {away && (
        <p className="t-small apollo-levels__note">
          You have a problem open in <MathMarkdown kind="authored">{away.where}</MathMarkdown>:{" "}
          <button type="button" className="link link--ui" disabled={busy} onClick={() => onStarted(away.sessionId)}>
            {away.label}
          </button>
        </p>
      )}
      {notice && (
        <div className="apollo-levels__empty">
          <p className="t-lead apollo-browse__empty">{notice.reason}</p>
          {notice.difficulties.map((d) => (
            <button key={d} type="button" className="link link--ui" onClick={() => seeDifficulty(d)}>
              See {d} problems
            </button>
          ))}
        </div>
      )}
      {!ladder && problems?.length === 0 && (
        <p className="t-lead apollo-browse__empty">
          No {difficulty} problems for this concept yet — try another difficulty.
        </p>
      )}
      {count > 0 && (
        // Nothing to read on screen: the rows speak for themselves. Kept for screen readers and as the place a
        // linked open moves focus to.
        <h2 ref={promptRef} tabIndex={-1} className="sr-only">
          {ladder ? "Pick a problem" : "Pick a problem to teach"}
        </h2>
      )}
      {levelRows && classId !== null && count > 0 && (
        <ApolloProblemLevels
          rows={levelRows}
          classId={classId}
          resumeId={picker?.resume?.session_id}
          busy={busy}
          onStart={(problemId, stage) => void start(problemId, stage)}
          onContinue={onStarted}
        />
      )}
      {!ladder && problems !== null && count > 0 && (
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
                    session); the result and the chevron that opens a long statement sit at the right end, above
                    that target. */}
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
                  {isLong && (
                    <MoreButton open={isExpanded} controls={textId} onToggle={() => toggleProblem(p.id)} />
                  )}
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
                {band && feedback && feedbackOpen && (
                  <FeedbackPanel id={feedbackPanelId} band={band} feedback={feedback} />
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
        <div ref={scrollerRef} className="scroller">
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
                {/* One grid: the title and the difficulty share the first line, the panel spans below. */}
                <div className="apollo-browse__picker" ref={pickerRef}>
                  {concept && (
                    <h1 className="t-display apollo-browse__title">
                      <MathMarkdown kind="authored">{concept.display_name}</MathMarkdown>
                    </h1>
                  )}
                  <SegmentedControl
                    label="Difficulty"
                    options={DIFFICULTY_OPTIONS}
                    value={difficulty}
                    onChange={setDifficulty}
                  >
                    {/* The slider sets the level each row's button starts. It never hides a problem. */}
                    {picker && level && (levelRows?.length ?? 0) > 0 && (
                      <ApolloLadderPicker picker={picker} stage={level} onChange={chooseLevel} disabled={busy} />
                    )}
                    {list}
                  </SegmentedControl>
                  {/* A course with stages on starts only from a picked problem, also while its list loads. */}
                  {!listedHere?.staged && (
                    <button
                      type="button"
                      className="link link--ui apollo-browse__surprise"
                      disabled={busy || !listedHere}
                      aria-busy={(busy && startingId === null) || undefined}
                      onClick={() => start()}
                    >
                      Surprise me
                    </button>
                  )}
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
