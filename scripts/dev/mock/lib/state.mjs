// In-memory state. Reset on restart or POST /__mock/reset.

import { PERSONAS, personaFor } from "../fixtures/classes.mjs";
import { seedChats } from "../fixtures/chats.mjs";
import { SEEDED_SESSIONS } from "../fixtures/apollo-sessions.mjs";
import { problemById } from "../fixtures/apollo-catalog.mjs";
import { START_XP } from "../fixtures/progress.mjs";
import { teachingSteps, topicsFor } from "../fixtures/kg.mjs";
import { newExamState } from "../fixtures/apollo-exam.mjs";
import { newPracticeState } from "../fixtures/apollo-practice.mjs";
import { config } from "./config.mjs";

export const state = {
  /** persona -> Map(chat_id -> chat) */
  chats: new Map(),
  /** session id -> session */
  sessions: new Map(),
  /** persona -> { xp, attempts: [], grades: Map(problemId -> grade) } */
  students: new Map(),
  nextSessionId: 10001,
  nextAttemptId: 50001,
};

function newSession({ id, classId, problemId, persona = "maya", messages = [], reveal = 0, covered = 0, stage = 4, ...rest }) {
  const problem = problemId ? problemById(problemId) : null;
  const attemptId = state.nextAttemptId++;
  const steps = teachingSteps(problem);
  const topics = topicsFor(problem);
  const revealed = Math.min(reveal, steps.length);
  const coveredIds = new Set(topics.slice(0, covered).map((t) => t.step_id));
  return {
    id,
    persona,
    classId,
    problemId,
    attemptId,
    stage,
    practice: stage <= 3 ? newPracticeState(stage, config.finished) : null,
    exam: stage === 5 ? newExamState(config.finished) : null,
    status: rest.status ?? "active",
    phase: rest.status === "ended" ? "BETWEEN" : "TEACHING",
    askHoot: rest.askHoot ?? true,
    messages: messages.map((m, i) => ({ ...m, turn_index: i })),
    revealed,
    covered: coveredIds,
    showcase: Boolean(rest.showcase),
    overrides: new Map(),
    replyCursor: Math.floor(messages.length / 2),
    doneProfile: rest.doneProfile ?? null,
    loadDelayMs: rest.loadDelayMs ?? 0,
    /** Set by magic words for the next Done on this session. */
    pendingBand: null,
    pendingGradeMs: null,
    /** Pending confirmation intent ("done" ...) from lane D. */
    pendingIntent: null,
    grading: false,
    graded: false,
  };
}

export function createSession(fields) {
  const id = fields.id ?? state.nextSessionId++;
  const sess = newSession({ ...fields, id });
  state.sessions.set(id, sess);
  return sess;
}

/** Fresh attempt on the same session (retry / restart / next). */
export function resetAttempt(sess, problemId = sess.problemId) {
  const fresh = newSession({ id: sess.id, classId: sess.classId, problemId, persona: sess.persona });
  Object.assign(sess, fresh);
  return sess;
}

export function student(persona) {
  const p = personaFor(persona);
  if (!state.students.has(p)) {
    const history = Boolean(PERSONAS[p]?.history);
    state.students.set(p, {
      xp: history ? START_XP.withHistory : START_XP.without,
      history,
      attempts: [],
      grades: new Map(),
    });
  }
  return state.students.get(p);
}

export function chatsFor(persona) {
  const p = personaFor(persona);
  if (!state.chats.has(p)) {
    const seeded = PERSONAS[p]?.history ? seedChats() : [];
    state.chats.set(p, new Map(seeded.map((c) => [c.chat_id, c])));
  }
  return state.chats.get(p);
}

export function resetState() {
  state.chats.clear();
  state.sessions.clear();
  state.students.clear();
  state.nextSessionId = 10001;
  state.nextAttemptId = 50001;
  for (const seed of SEEDED_SESSIONS) createSession(seed);
}

export function summary() {
  return {
    sessions: [...state.sessions.values()].map((s) => ({
      id: s.id,
      classId: s.classId,
      problemId: s.problemId,
      status: s.status,
      messages: s.messages.length,
      revealed: s.revealed,
      covered: s.covered.size,
      doneProfile: s.doneProfile,
      pendingBand: s.pendingBand,
    })),
    students: Object.fromEntries([...state.students.entries()].map(([k, v]) => [k, { xp: v.xp, attempts: v.attempts.length }])),
    chats: Object.fromEntries([...state.chats.entries()].map(([k, v]) => [k, v.size])),
  };
}
