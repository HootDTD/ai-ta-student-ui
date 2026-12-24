// Apollo stages: what a course with `stages` on adds to the problem list, the
// session start and the session snapshot.

import { config } from "../lib/config.mjs";
import { state } from "../lib/state.mjs";
import { conceptBySlug, problemById, problemsForConcept, publicProblem } from "./apollo-catalog.mjs";
import { examSnapshot } from "./apollo-exam.mjs";
import { practiceSnapshot } from "./apollo-practice.mjs";

const NAMES = { 1: "Walkthrough", 2: "Guided", 3: "Coached", 4: "Teach Apollo", 5: "Exam" };

const EMPTY_REASONS = {
  no_problems: "There are no problems here yet.",
  no_script: "Practice isn't ready for these problems yet.",
  all_practiced: "You've already practiced all of these.",
};

const CLOSED_REASONS = {
  problem_withdrawn: "This problem was withdrawn.",
  replaced: "You started another problem, so this session closed.",
  ended_by_student: "You ended this session.",
};

const sessions = () => [...state.sessions.values()];

/** A stage session the student has not finished. */
export function unfinished(sess) {
  if (sess.stage === 4) return false;
  return sess.stage === 5 ? sess.exam.state !== "graded" : !sess.practice.finished;
}

export function practisedProblems(persona) {
  return new Set(sessions().filter((s) => s.persona === persona && s.practice?.opened).map((s) => s.problemId));
}

/** The last problem of each concept has no step script, so practice stages skip it. */
export function isOffered(persona, stage, slug, problemId) {
  if (stage >= 4) return !practisedProblems(persona).has(problemId);
  return problemsForConcept(slug).at(-1).id !== problemId;
}

function recommend(finished) {
  const available = config.stages;
  if (!finished.length) {
    return {
      stage: available[0],
      reason_code: "new_concept",
      reason: "This is a new concept for you.",
      harder: false,
    };
  }
  const last = finished.at(-1);
  const next = available.find((s) => s > last);
  return next
    ? { stage: next, reason_code: "clean_run", reason: `You finished ${NAMES[last]}.`, harder: false }
    : { stage: available.at(-1), reason_code: "exam_advanced", reason: "Try a harder problem.", harder: true };
}

function resume(persona, classId) {
  const sess = sessions().find(
    (s) =>
      s.persona === persona &&
      s.classId === classId &&
      s.status === "active" &&
      s.problemId !== config.withdrawn &&
      unfinished(s),
  );
  if (!sess) return null;
  const problem = problemById(sess.problemId);
  return {
    session_id: sess.id,
    stage: sess.stage,
    problem_id: sess.problemId,
    // Some bank problems name a concept the catalogue does not list.
    concept_id: conceptBySlug(problem.concept_id)?.concept_id ?? null,
    difficulty: problem.difficulty,
  };
}

function add(map, code, stage) {
  map[code] ??= [];
  if (!map[code].includes(stage)) map[code].push(stage);
}

/** The `stages` key. `problems` are the concept's browse rows at every difficulty. */
export function stagePicker({ persona, classId, slug, difficulty, problems }) {
  const done = {};
  const started = {};
  const grades = { 4: {}, 5: {} };
  for (const p of problems) {
    if (p.grade) {
      add(done, p.id, 4);
      grades[4][p.id] = p.grade;
    } else if (p.attempted) add(started, p.id, 4);
  }
  const ids = new Set(problems.map((p) => p.id));
  for (const s of sessions()) {
    if (s.persona !== persona || s.classId !== classId || s.stage === 4 || !ids.has(s.problemId)) continue;
    add(unfinished(s) ? started : done, s.problemId, s.stage);
    if (s.stage === 5 && !unfinished(s)) {
      const { rubric, feedback } = examSnapshot(s).report;
      grades[5][s.problemId] = { ...rubric.overall, feedback: feedback?.headline ?? null };
    }
  }

  const shown = problems.filter((p) => !difficulty || p.difficulty === difficulty);
  const finished = [...new Set(Object.values(done).flat())].sort();
  const offered = {};
  const empty = {};
  for (const stage of config.stages) {
    offered[stage] = shown.filter((p) => isOffered(persona, stage, slug, p.id)).map((p) => p.id);
    if (offered[stage].length) continue;
    const reason_code = !shown.length ? "no_problems" : stage <= 3 ? "no_script" : "all_practiced";
    const others = problems.filter((p) => p.difficulty !== difficulty && isOffered(persona, stage, slug, p.id));
    empty[stage] = {
      reason_code,
      reason: EMPTY_REASONS[reason_code],
      topup_queued: false,
      other_difficulties: [...new Set(others.map((p) => p.difficulty))],
    };
  }

  const onlyShown = (map) => Object.fromEntries(shown.filter((p) => map[p.id]).map((p) => [p.id, map[p.id]]));
  const open = resume(persona, classId);
  return {
    available: config.stages,
    recommended: recommend(finished),
    finished,
    offered,
    done: onlyShown(done),
    started: Object.fromEntries(
      Object.entries(onlyShown(started))
        .map(([code, stages]) => [code, stages.filter((s) => !done[code]?.includes(s))])
        .filter(([, stages]) => stages.length),
    ),
    grades,
    empty,
    ...(open ? { resume: open } : {}),
  };
}

function closed(sess) {
  let reason_code = "ended_by_student";
  if (sess.problemId === config.withdrawn) reason_code = "problem_withdrawn";
  else if (sessions().some((s) => s.id > sess.id && s.persona === sess.persona && s.classId === sess.classId)) {
    reason_code = "replaced";
  }
  return { reason_code, reason: CLOSED_REASONS[reason_code] };
}

/** Keys a session snapshot gains; they override the Teach Apollo ones. */
export function stageSnapshot(sess) {
  const out = { stage: sess.stage };
  if (sess.status !== "active") out.closed = closed(sess);
  if (sess.stage === 4) return out;
  return {
    ...out,
    ask_hoot_available: false,
    problem: publicProblem(problemById(sess.problemId)),
    messages: sess.messages.map((m) => ({ id: sess.id * 1000 + m.turn_index, ...m })),
    ...(sess.stage === 5 ? examSnapshot(sess) : practiceSnapshot(sess)),
  };
}
