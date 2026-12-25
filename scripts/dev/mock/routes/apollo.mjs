// Apollo endpoints: browse, sessions, the teaching turn (SSE + blocking),
// Done, retry / next / restart / end, and progress.

import { config, isEmptyForced, parseMagic, scaled } from "../lib/config.mjs";
import { apolloError, canonicalErrorCode } from "../lib/apollo-errors.mjs";
import { delay, openSse, readJson, sendJson } from "../lib/http.mjs";
import { FORBIDDEN, SESSION_PATH, loadSession, pushMessage, sendErr, studentTurns } from "../lib/apollo-session.mjs";
import { createSession, resetAttempt, state, student } from "../lib/state.mjs";
import { sleep } from "../lib/util.mjs";
import { isEnrolled } from "./hoot.mjs";
import {
  FORBIDDEN_CLASSES,
  conceptById,
  conceptBySlug,
  conceptsForClass,
  problemById,
  problemsForConcept,
  publicProblem,
  seededGrade,
} from "../fixtures/apollo-catalog.mjs";
import {
  APOLLO_LONG_REPLY,
  APOLLO_REPLIES,
  ASIDE_IN_SCOPE,
  ASIDE_OUT_OF_SCOPE,
  ASK_HOOT_CAP,
  INTENT_PROMPTS,
  LINES,
  WORKING,
} from "../fixtures/apollo-sessions.mjs";
import { buildEdges, nodeFromStep, showcaseNodes, teachingSteps, topicsFor } from "../fixtures/kg.mjs";
import { DONE_PROFILES, buildDone } from "../fixtures/done-reports.mjs";
import { XP_FOR_LEVEL, progressResponse } from "../fixtures/progress.mjs";
import { isOffered, practisedProblems, stagePicker, stageSnapshot, unfinished } from "../fixtures/apollo-stages.mjs";
import { examDone } from "./apollo-exam.mjs";

/** 403 for archived / not-enrolled classes, else null. */
function classGate(who, classId) {
  if (FORBIDDEN_CLASSES.has(classId)) return FORBIDDEN;
  if (!isEnrolled(who.persona, classId)) return FORBIDDEN;
  return null;
}

function missingQuery(name) {
  return {
    status: 422,
    body: { detail: [{ type: "missing", loc: ["query", name], msg: "Field required", input: null }] },
  };
}

// ---------------------------------------------------------------------------
// Session views
// ---------------------------------------------------------------------------

function sessionProblem(sess) {
  return sess.problemId ? problemById(sess.problemId) : null;
}

export function sessionKg(sess) {
  const problem = sessionProblem(sess);
  const steps = teachingSteps(problem);
  const revealedSteps = steps.slice(0, sess.revealed);
  let nodes = revealedSteps.map((s, i) => nodeFromStep(s, sess.attemptId, i));
  if (sess.showcase) nodes = [...nodes, ...showcaseNodes(sess.attemptId)];
  nodes = nodes.map((n) => {
    const o = sess.overrides.get(n.node_id);
    return o ? { ...n, status: o.status, student_belief: o.student_belief } : n;
  });
  return { nodes, edges: buildEdges(nodes, sess.attemptId, steps) };
}

function topicCounts(sess) {
  const topics = topicsFor(sessionProblem(sess));
  return { graded_topic_total: topics.length, open_graded_topics: topics.length - sess.covered.size };
}

/** `set?longproblem=1`: a statement long enough to need the problem pane's own scroll. */
const LONG_PROBLEM = String.raw`A water treatment plant draws from a reservoir through a horizontal pipeline that narrows twice before the filter house, from the inlet to a middle section of 0.030 square metres and an outlet of 0.020. An engineer has surveyed the line during steady operation and recorded the values below. Treat the water as incompressible, ignore friction losses and assume that each reading was taken on the centre streamline.

| Quantity | Symbol | Value |
| :--- | :---: | ---: |
| Inlet area | $A_1$ | $0.050\ \mathrm{m^2}$ |
| Inlet speed | $v_1$ | $1.6\ \mathrm{m/s}$ |
| Inlet pressure | $P_1$ | $220\ \mathrm{kPa}$ |
| Density | $\rho$ | $1000\ \mathrm{kg/m^3}$ |

First find the speed of the water in the middle section and in the outlet section. Then find the pressure in each of those two sections, and say which section is at the lowest pressure and why. Finally, explain what would happen to the outlet pressure if the plant doubled the inlet speed while every area stayed the same.`;

/** `set?tableproblem=1`: Markdown in a statement, with a table wider than the pane. */
const TABLE_PROBLEM = String.raw`A pump test on a horizontal pipe gave the readings in the table. Use them to answer both parts.

1. Find the outlet speed $v_2$.
2. Find the outlet pressure $P_2$, using $P_1 + \tfrac{1}{2}\rho v_1^2 = P_2 + \tfrac{1}{2}\rho v_2^2$.

| Run | Inlet area $A_1$ | Outlet area $A_2$ | Inlet speed $v_1$ | Inlet pressure $P_1$ | Water temperature | Measured by |
| :--- | ---: | ---: | ---: | ---: | ---: | :--- |
| First | $0.050\ \mathrm{m^2}$ | $0.020\ \mathrm{m^2}$ | $1.6\ \mathrm{m/s}$ | $220\ \mathrm{kPa}$ | $18\ \mathrm{^\circ C}$ | morning shift |
| Second | $0.050\ \mathrm{m^2}$ | $0.020\ \mathrm{m^2}$ | $1.8\ \mathrm{m/s}$ | $231\ \mathrm{kPa}$ | $19\ \mathrm{^\circ C}$ | evening shift |

Assume:

- the water is **incompressible**;
- friction losses can be ignored.`;

function snapshot(sess) {
  const problem = sessionProblem(sess);
  const concept = problem ? conceptBySlug(problem.concept_id) : null;
  const out = {
    session_id: sess.id,
    user_id: "mock-user",
    search_space_id: sess.classId,
    concept_id: concept?.concept_id ?? null,
    concept_cluster_id: problem?.concept_id ?? "",
    status: sess.status,
    phase: sess.phase,
    problem: sess.problemId === config.withdrawn ? null : publicProblem(problem),
    kg: sessionKg(sess),
    ask_hoot_available: Boolean(problem) && sess.askHoot,
    messages: sess.messages.map((m) => {
      const out = { role: m.role, content: m.content, turn_index: m.turn_index };
      if (m.intent) out.intent = m.intent;
      if (m.aside) out.aside = m.aside;
      return out;
    }),
  };
  // A stage session keeps its stage even after the switch is turned off.
  const view = config.stages.length || sess.stage !== 4 ? { ...out, ...stageSnapshot(sess) } : out;
  if (config.longproblem && view.problem) view.problem = { ...view.problem, problem_text: LONG_PROBLEM };
  if (config.tableproblem && view.problem) view.problem = { ...view.problem, problem_text: TABLE_PROBLEM };
  return view;
}

function asideCount(sess) {
  return sess.messages.filter((m) => m.intent === "reference_aside").length;
}

/** A session for a Teach Apollo route; stage sessions are refused. */
async function loadTeachSession(ctx, id) {
  const sess = await loadSession(ctx, id);
  if (!sess || sess.stage === 4) return sess;
  sendErr(ctx.res, apolloError("wrong_stage_route"));
  return null;
}

// ---------------------------------------------------------------------------
// Browse
// ---------------------------------------------------------------------------

function listConcepts(ctx) {
  const raw = ctx.url.searchParams.get("search_space_id");
  if (!raw) return sendErr(ctx.res, missingQuery("search_space_id"));
  const classId = Number(raw);
  const gate = classGate(ctx.who, classId);
  if (gate) return sendErr(ctx.res, gate);
  if (isEmptyForced("concepts")) return sendJson(ctx.res, 200, { concepts: [] });
  return sendJson(ctx.res, 200, { concepts: conceptsForClass(classId) });
}

function gradeFor(who, slug, index, problemId) {
  const live = student(who.persona).grades.get(problemId);
  if (live) return { attempted: true, grade: live };
  if (!student(who.persona).history) return null;
  return seededGrade(slug, index);
}

async function listProblems(ctx) {
  const q = ctx.url.searchParams;
  if (!q.get("search_space_id")) return sendErr(ctx.res, missingQuery("search_space_id"));
  if (!q.get("concept_id")) return sendErr(ctx.res, missingQuery("concept_id"));
  const classId = Number(q.get("search_space_id"));
  const gate = classGate(ctx.who, classId);
  if (gate) return sendErr(ctx.res, gate);
  const concept = conceptById(q.get("concept_id"));
  const allowed = conceptsForClass(classId).some((c) => c.concept_id === concept?.concept_id);
  if (!concept || !allowed) return sendErr(ctx.res, apolloError("no_matching_concept"));
  await delay(350);
  const difficulty = q.get("difficulty");
  const all = (isEmptyForced("problems") ? [] : problemsForConcept(concept.slug)).map((p, i) => {
    const g = gradeFor(ctx.who, concept.slug, i, p.id);
    return {
      id: p.id,
      difficulty: p.difficulty,
      problem_text: p.problem_text,
      attempted: Boolean(g?.attempted),
      grade: g?.grade ?? null,
    };
  });
  const problems = all.filter((p) => !difficulty || p.difficulty === difficulty);
  if (!config.stages.length) return sendJson(ctx.res, 200, { problems });
  const stages = stagePicker({ persona: ctx.who.persona, classId, slug: concept.slug, difficulty, problems: all });
  return sendJson(ctx.res, 200, { problems, stages });
}

/** Starting a session closes the open stage ones; the seeded Teach Apollo sessions stay usable. */
function closeStageSessions(persona, classId) {
  for (const s of state.sessions.values()) {
    if (s.persona === persona && s.classId === classId && unfinished(s)) s.status = "ended";
  }
}

async function startSession(ctx) {
  const body = await readJson(ctx.req);
  const classId = Number(body.search_space_id);
  const gate = classGate(ctx.who, classId);
  if (gate) return sendErr(ctx.res, gate);
  const concept = conceptById(body.concept_id);
  if (!concept || !conceptsForClass(classId).some((c) => c.concept_id === concept.concept_id)) {
    return sendErr(ctx.res, apolloError("no_matching_concept"));
  }
  const on = config.stages.length > 0;
  const stage = Number(body.stage ?? 4);
  if (!on && stage !== 4) return sendErr(ctx.res, apolloError("stages_not_enabled"));
  if (on && !config.stages.includes(stage)) return sendErr(ctx.res, apolloError("stage_not_available"));
  if (stage !== 4 && !body.problem_id) return sendErr(ctx.res, apolloError("problem_required"));
  await delay(1200);
  const difficulty = String(body.difficulty || "intro");
  const pool = problemsForConcept(concept.slug);
  let problem;
  if (body.problem_id) {
    problem = pool.find((p) => p.id === body.problem_id);
    if (!problem) {
      return sendErr(
        ctx.res,
        apolloError("problem_not_found", { problemId: body.problem_id, conceptId: concept.concept_id }),
      );
    }
    if (on && !isOffered(ctx.who.persona, stage, concept.slug, problem.id)) {
      return sendErr(ctx.res, apolloError(stage <= 3 ? "step_script_unavailable" : "problem_already_practiced"));
    }
  } else {
    // "Surprise me": an untried problem at this difficulty, else pool_exhausted.
    const grades = student(ctx.who.persona).grades;
    const practised = practisedProblems(ctx.who.persona);
    problem = pool.find(
      (p, i) =>
        p.difficulty === difficulty && !practised.has(p.id) && !grades.has(p.id) && !(student(ctx.who.persona).history && seededGrade(concept.slug, i)),
    );
    if (!problem) {
      return sendErr(ctx.res, apolloError("pool_exhausted", { conceptSlug: concept.slug, difficulty }));
    }
  }
  if (on) closeStageSessions(ctx.who.persona, classId);
  const sess = createSession({ classId, problemId: problem.id, persona: ctx.who.persona, stage });
  return sendJson(ctx.res, 200, {
    session_id: sess.id,
    attempt_id: sess.attemptId,
    problem: publicProblem(problemById(problem.id)),
    ...(on ? { stage } : {}),
  });
}

async function startFromHoot(ctx) {
  const body = await readJson(ctx.req);
  const classId = Number(body.search_space_id);
  const gate = classGate(ctx.who, classId);
  if (gate) return sendErr(ctx.res, gate);
  const concept = conceptsForClass(classId)[0];
  if (!concept) return sendErr(ctx.res, apolloError("no_matching_concept"));
  await delay(2000);
  const problem = problemsForConcept(concept.slug)[0];
  const sess = createSession({ classId, problemId: problem.id, persona: ctx.who.persona });
  return sendJson(ctx.res, 200, { session_id: sess.id, attempt_id: sess.attemptId, problem: publicProblem(problem) });
}

async function readSession(ctx, id) {
  const sess = await loadSession(ctx, id);
  if (!sess) return;
  if (sess.loadDelayMs) await delay(sess.loadDelayMs);
  return sendJson(ctx.res, 200, snapshot(sess));
}

// ---------------------------------------------------------------------------
// The teaching turn
//
// planTurn() decides the lane, applies the state change (the backend commits
// even if the client disconnects), and returns a script:
//   steps:    [{ wait, event, data }]   frames, each after `wait` ms
//   terminal: { kind: "complete", wait, payload }
//           | { kind: "error", wait, status, body }
//           | { kind: "drop", wait }
//   pre:      { status, body }          HTTP error before any stream
// ---------------------------------------------------------------------------

const PACE = {
  normal: { reading: 300, thinking: 3500, reply: 7000, complete: 20 },
  slow: { reading: 1200, thinking: 9000, reply: 14000, complete: 20 },
  fast: { reading: 150, thinking: 300, reply: 500, complete: 20 },
};

const AFFIRM = /^(yes|yeah|yep|sure|ok(ay)?|go ahead|please do|do it|grade)/i;
const OFF_TOPIC = /(weather|football|capital of|movie|recipe)/i;

function gradeDelay(sess) {
  if (sess.pendingGradeMs != null) return sess.pendingGradeMs;
  if (config.gradeDelayMs != null) return config.gradeDelayMs;
  return 9000;
}

function applyMagicToSession(sess, words) {
  if (words.has("band")) sess.pendingBand = String(words.get("band"));
  if (words.has("grade")) {
    const g = String(words.get("grade"));
    if (g === "slow") sess.pendingGradeMs = 20000;
    else if (g === "fast") sess.pendingGradeMs = 150;
    else if (Number.isFinite(Number(g))) sess.pendingGradeMs = Number(g);
  }
}

function nextApolloReply(sess, words) {
  if (words.has("long")) return APOLLO_LONG_REPLY;
  const problem = sessionProblem(sess);
  sess.replyCursor += 1;
  if (problem?.concept_id === "integration_by_parts") {
    return APOLLO_REPLIES[(sess.replyCursor - 1) % APOLLO_REPLIES.length];
  }
  const steps = teachingSteps(problem).slice(0, sess.revealed);
  const last = steps[steps.length - 1];
  const label = last?.content?.label || last?.content?.concept || last?.content?.term || "that step";
  const templates = [
    `Okay, so "${label}" comes into it. Why does that matter here, and what would go wrong without it?`,
    `I think I see where "${label}" fits. What do I do right after that?`,
    `Can you show me how "${label}" works with the actual numbers in the problem?`,
    "Wait, I'm not sure I follow the last step. Could you say it another way?",
  ];
  return templates[(sess.replyCursor - 1) % templates.length];
}

/** Reveal teaching steps and cover topics. Returns newly covered topics. */
function teach(sess, words) {
  const problem = sessionProblem(sess);
  const steps = teachingSteps(problem);
  const topics = topicsFor(problem);
  const before = sess.revealed;
  sess.revealed = Math.min(steps.length, sess.revealed + 2);
  const revealedIds = new Set(steps.slice(0, sess.revealed).map((s) => s.id));
  const fresh = [];
  const cover = (t) => {
    if (sess.covered.has(t.step_id)) return;
    sess.covered.add(t.step_id);
    fresh.push(t);
  };
  if (words.has("cover-all")) {
    topics.forEach(cover);
  } else if (words.has("cover") || words.has("cover-dup")) {
    const next = topics.find((t) => !sess.covered.has(t.step_id));
    if (next) cover(next);
  } else {
    // Natural pace: at most one topic per turn, only once its step is taught.
    const next = topics.find((t) => !sess.covered.has(t.step_id) && revealedIds.has(t.step_id));
    if (next && sess.revealed > before) cover(next);
  }
  if (words.has("cover-all") || words.has("cover")) {
    // Make sure covered topics also show up in the KG.
    const needed = Math.max(...topics.filter((t) => sess.covered.has(t.step_id)).map((t) => steps.findIndex((s) => s.id === t.step_id) + 1), 0);
    sess.revealed = Math.max(sess.revealed, Math.min(needed, steps.length));
  }
  const covered = fresh.map((t) => ({
    node_id: `n${sess.attemptId}-${t.step_id}`,
    display_name: t.display_name,
  }));
  if (words.has("cover-dup") && covered.length) {
    covered.push({ node_id: `${covered[0].node_id}-dup`, display_name: covered[0].display_name });
  }
  return { added: sess.revealed - before, covered };
}

function chatPayload(sess, reply, added, covered, extra = {}) {
  return {
    apollo_reply: reply,
    kg_entries_added: added,
    kg: sessionKg(sess),
    covered_topics: covered,
    ...topicCounts(sess),
    question_target: null,
    ...extra,
  };
}

function doneProfileFor(sess) {
  const p = sess.pendingBand ?? sess.doneProfile ?? config.done;
  if (p) return p;
  const total = topicsFor(sessionProblem(sess)).length || 1;
  const ratio = sess.covered.size / total;
  return ratio >= 0.8 ? "advanced" : ratio >= 0.4 ? "intermediate" : "beginner";
}

/** Grade the session (state change). Returns {error} or {result}. */
function gradeSession(sess) {
  const profile = doneProfileFor(sess);
  sess.pendingBand = null;
  sess.pendingGradeMs = null;
  if (profile.startsWith("error:") || profile === "fail") {
    const code = profile === "fail" ? "coverage_grading_failed" : canonicalErrorCode(profile.slice(6));
    return { error: apolloError(code, { sessionId: sess.id, attemptId: sess.attemptId }) };
  }
  const known = DONE_PROFILES.includes(profile) ? profile : "intermediate";
  const st = student(sess.persona);
  const problem = sessionProblem(sess);
  const result = buildDone({
    profile: known,
    topics: topicsFor(problem),
    xpBefore: st.xp,
    transcript: sess.messages.map((m) => ({ role: m.role, content: m.content })),
  });
  st.xp = result.xp_after;
  const overall = result.rubric.overall;
  const concept = conceptBySlug(problem?.concept_id);
  st.attempts.unshift({
    attempt_id: sess.attemptId,
    problem_id: sess.problemId,
    concept_id: concept?.concept_id ?? null,
    concept_display_name: concept?.display_name ?? null,
    difficulty: problem?.difficulty ?? "intro",
    score: overall.score ?? null,
    letter: overall.letter || null,
    band: overall.band ?? null,
    created_at: new Date().toISOString(),
  });
  if (sess.problemId) {
    st.grades.set(sess.problemId, {
      score: overall.score ?? null,
      letter: overall.letter ?? "",
      band: overall.band ?? null,
      feedback: result.feedback?.headline ?? null,
    });
  }
  sess.phase = "REPORT";
  sess.graded = true;
  return { result };
}

function planTurn(sess, body) {
  const raw = String(body.message ?? "");
  const { words, text } = parseMagic(raw);
  const askHoot = body.ask_hoot === true;
  const pace = PACE[words.has("slow") ? "slow" : words.has("fast") ? "fast" : config.turn] ?? PACE.normal;
  const ctx = { sessionId: sess.id, attemptId: sess.attemptId, utterance: text || raw, kg: sessionKg(sess) };

  // Pre-stream failures are real HTTP statuses (auth, ownership, body
  // validation); everything raised inside the turn is an in-band `error`.
  if (words.has("err-pre")) return { pre: apolloError(words.get("err-pre"), ctx) };

  const steps = [{ wait: 0, event: "received", data: { session_id: sess.id } }];
  const working = (wait, stage, message = WORKING[stage]) => steps.push({ wait, event: "working", data: { stage, message } });

  // The frozen / busy gates run at the top of the turn task, after the
  // stream has already sent received + accepted (chat.py, chat_stream.py).
  if (sess.status === "ended" || sess.grading) {
    working(0, "accepted", askHoot ? WORKING.acceptedHoot : WORKING.accepted);
    const code = sess.status === "ended" ? "session_frozen" : "grading_in_progress";
    return { steps, terminal: { kind: "error", wait: 250, ...apolloError(code, ctx) } };
  }

  // ChatRequest.message has no min length; an empty teaching turn fails in
  // the parser, inside the stream.
  if (!askHoot && !text && words.size === 0) {
    working(0, "accepted");
    working(300, "reading");
    return { steps, terminal: { kind: "error", wait: 1500, ...apolloError("parser_could_not_extract", { ...ctx, utterance: raw }) } };
  }

  applyMagicToSession(sess, words);

  // ---- Ask Hoot aside (lanes C, F) ---------------------------------------
  if (askHoot) {
    working(0, "accepted", WORKING.acceptedHoot);
    pushMessage(sess, { role: "student", content: raw });
    const count = asideCount(sess);
    let reply;
    let payload;
    if (!text) {
      reply = LINES.resume;
      pushMessage(sess, { role: "apollo", content: LINES.askEmpty, intent: "reference_aside", aside: { text: LINES.askEmpty, citations: [], in_scope: true } });
      pushMessage(sess, { role: "apollo", content: reply });
      payload = chatPayload(sess, reply, 0, [], {
        message_kind: "reference_aside",
        aside: { text: LINES.askEmpty, citations: [], in_scope: true },
        intent_executed: { intent: "reference_question", aside_count: count },
      });
      return { steps, terminal: { kind: "complete", wait: 900, payload, reply } };
    }
    if (count >= ASK_HOOT_CAP || words.has("lookupfail")) {
      reply = words.has("lookupfail") ? LINES.askApology : LINES.askCap;
      pushMessage(sess, { role: "apollo", content: reply });
      payload = chatPayload(sess, reply, 0, []);
      return { steps, terminal: { kind: "complete", wait: 1000, payload, reply } };
    }
    const aside = words.has("oos") || OFF_TOPIC.test(text) ? ASIDE_OUT_OF_SCOPE : ASIDE_IN_SCOPE;
    reply = aside.in_scope ? LINES.resume : LINES.resumeOutOfScope;
    pushMessage(sess, { role: "apollo", content: aside.text, intent: "reference_aside", aside });
    pushMessage(sess, { role: "apollo", content: reply });
    payload = chatPayload(sess, reply, 0, [], {
      message_kind: "reference_aside",
      aside,
      intent_executed: { intent: "reference_question", aside_count: count + 1 },
    });
    return { steps, terminal: { kind: "complete", wait: words.has("slow") ? 12000 : 5500, payload, reply } };
  }

  working(0, "accepted");
  pushMessage(sess, { role: "student", content: raw });

  // ---- Affirmed pending Done (lane E): no grading frame ------------------
  if (sess.pendingIntent === "done" && AFFIRM.test(text)) {
    sess.pendingIntent = null;
    // Grading runs inside the turn with only the accepted frame showing.
    const wait = gradeDelay(sess);
    const graded = gradeSession(sess);
    if (graded.error) return { steps, terminal: { kind: "error", wait, ...graded.error } };
    const reply = LINES.affirmedDone;
    pushMessage(sess, { role: "apollo", content: reply });
    const payload = chatPayload(sess, reply, 0, [], { intent_executed: { intent: "done", result: graded.result } });
    steps.push({ wait, event: "reply", data: { apollo_reply: reply } });
    return { steps, terminal: { kind: "complete", wait: pace.complete, payload, reply } };
  }
  sess.pendingIntent = null;

  // ---- Intent confirmation (lane D) --------------------------------------
  if (words.has("pending")) {
    const intent = INTENT_PROMPTS[String(words.get("pending"))] ? String(words.get("pending")) : "done";
    const reply = INTENT_PROMPTS[intent];
    sess.pendingIntent = intent;
    pushMessage(sess, { role: "apollo", content: reply });
    const payload = chatPayload(sess, reply, 0, [], { intent_pending: { intent, confidence: 0.82 } });
    steps.push({ wait: 1500, event: "reply", data: { apollo_reply: reply } });
    return { steps, terminal: { kind: "complete", wait: pace.complete, payload, reply } };
  }

  working(pace.reading, "reading");

  // ---- In-turn error before reply (lane G) / drop -------------------------
  if (words.has("err")) {
    sess.messages.pop(); // the backend rolls the failed turn back
    const err = apolloError(words.get("err") === true ? "internal_error" : words.get("err"), ctx);
    return { steps, terminal: { kind: "error", wait: pace.thinking, ...err } };
  }
  if (words.has("drop")) return { steps, terminal: { kind: "drop", wait: pace.thinking } };

  working(pace.thinking, "thinking");

  const autoDone = words.has("done");
  const { added, covered } = teach(sess, words);
  const reply = autoDone ? LINES.autoDone : nextApolloReply(sess, words);
  pushMessage(sess, { role: "apollo", content: reply });
  steps.push({ wait: pace.reply, event: "reply", data: { apollo_reply: reply } });

  if (words.has("drop-after-reply")) return { steps, terminal: { kind: "drop", wait: 400 } };
  if (words.has("err-after-reply")) {
    const code = words.get("err-after-reply") === true ? "coverage_grading_failed" : words.get("err-after-reply");
    working(200, "grading");
    return { steps, terminal: { kind: "error", wait: 2500, ...apolloError(code, ctx) } };
  }

  // ---- Auto-done (lane B) -------------------------------------------------
  if (autoDone) {
    working(200, "grading");
    const wait = gradeDelay(sess);
    const graded = gradeSession(sess);
    if (graded.error) return { steps, terminal: { kind: "error", wait, ...graded.error } };
    const payload = chatPayload(sess, reply, added, covered, { intent_executed: { intent: "done", result: graded.result } });
    return { steps, terminal: { kind: "complete", wait, payload, reply } };
  }

  // ---- Ordinary teaching turn (lane A) ------------------------------------
  return { steps, terminal: { kind: "complete", wait: pace.complete, payload: chatPayload(sess, reply, added, covered), reply } };
}

/** `_error_event` message: body.message, then a string detail, then generic. */
function errorMessage(body) {
  for (const key of ["message", "detail"]) {
    if (typeof body?.[key] === "string" && body[key]) return body[key];
  }
  return "Something went wrong on Apollo's side — please try again.";
}

async function chatStream(ctx, id) {
  const sess = await loadTeachSession(ctx, id);
  if (!sess) return;
  const body = await readJson(ctx.req);
  const plan = planTurn(sess, body);
  if (plan.pre) return sendErr(ctx.res, plan.pre);
  const sse = openSse(ctx.req, ctx.res);
  let replied = false;
  for (const step of plan.steps) {
    await sse.wait(step.wait);
    replied = replied || step.event === "reply";
    sse.frame(step.event, { event: step.event, ...step.data });
  }
  const t = plan.terminal;
  await sse.wait(t.wait);
  if (t.kind === "drop") return sse.drop();
  if (t.kind === "error") {
    sse.frame("error", { event: "error", status: t.status, body: t.body, message: errorMessage(t.body) });
  } else {
    // Contract (chat_stream.py): exactly one `reply` precedes `complete`; the
    // short lanes (aside, intent confirmation, cap) get one synthesised here.
    if (!replied) sse.frame("reply", { event: "reply", apollo_reply: String(t.payload.apollo_reply ?? "") });
    sse.frame("complete", { event: "complete", payload: t.payload });
  }
  sse.end();
}

async function chatBlocking(ctx, id) {
  const sess = await loadTeachSession(ctx, id);
  if (!sess) return;
  const body = await readJson(ctx.req);
  const plan = planTurn(sess, body);
  if (plan.pre) return sendErr(ctx.res, plan.pre);
  const total = plan.steps.reduce((n, s) => n + s.wait, 0) + plan.terminal.wait;
  await sleep(scaled(total));
  const t = plan.terminal;
  if (t.kind === "drop") return ctx.res.socket?.destroy();
  if (t.kind === "error") return sendJson(ctx.res, t.status, t.body);
  return sendJson(ctx.res, 200, t.payload);
}

// ---------------------------------------------------------------------------
// Done, retry, next, restart, end
// ---------------------------------------------------------------------------

async function done(ctx, id) {
  const sess = await loadSession(ctx, id);
  if (!sess) return;
  if (sess.stage === 5) return examDone(ctx, sess);
  if (sess.stage !== 4) return sendErr(ctx.res, apolloError("wrong_stage_route"));
  const ectx = { sessionId: sess.id, attemptId: sess.attemptId };
  if (sess.status === "ended") return sendErr(ctx.res, apolloError("session_frozen", ectx));
  if (sess.grading) return sendErr(ctx.res, apolloError("grading_in_progress", ectx));
  if (studentTurns(sess) === 0) return sendErr(ctx.res, apolloError("empty_attempt", ectx));
  const wait = gradeDelay(sess);
  sess.grading = true;
  try {
    await sleep(scaled(wait));
    const graded = gradeSession(sess);
    if (graded.error) return sendErr(ctx.res, graded.error);
    return sendJson(ctx.res, 200, graded.result);
  } finally {
    sess.grading = false;
  }
}

async function retry(ctx, id) {
  const sess = await loadTeachSession(ctx, id);
  if (!sess) return;
  await delay(600);
  resetAttempt(sess);
  return sendJson(ctx.res, 200, { ok: true, attempt_id: sess.attemptId });
}

async function restartProblem(ctx, id) {
  const sess = await loadTeachSession(ctx, id);
  if (!sess) return;
  await delay(600);
  resetAttempt(sess);
  return sendJson(ctx.res, 200, { ok: true });
}

async function nextProblem(ctx, id) {
  const sess = await loadTeachSession(ctx, id);
  if (!sess) return;
  const body = await readJson(ctx.req);
  const difficulty = String(body.difficulty || "intro");
  const current = sessionProblem(sess);
  const slug = current?.concept_id ?? "integration_by_parts";
  await delay(1200);
  const grades = student(sess.persona).grades;
  const next = problemsForConcept(slug).find(
    (p) => p.difficulty === difficulty && p.id !== sess.problemId && !grades.has(p.id),
  );
  if (!next) return sendErr(ctx.res, apolloError("pool_exhausted", { conceptSlug: slug, difficulty }));
  resetAttempt(sess, next.id);
  return sendJson(ctx.res, 200, { session_id: sess.id, attempt_id: sess.attemptId, problem: publicProblem(next) });
}

async function endSession(ctx, id) {
  const sess = await loadSession(ctx, id);
  if (!sess) return;
  await delay(300);
  sess.status = "ended";
  sess.phase = "BETWEEN";
  return sendJson(ctx.res, 200, { ok: true });
}

// ---------------------------------------------------------------------------
// Progress
// ---------------------------------------------------------------------------

async function progress(ctx) {
  const raw = ctx.url.searchParams.get("search_space_id");
  if (!raw) return sendErr(ctx.res, missingQuery("search_space_id"));
  const classId = Number(raw);
  const gate = classGate(ctx.who, classId);
  if (gate) return sendErr(ctx.res, gate);
  await delay(500);
  const st = student(ctx.who.persona);
  const empty = isEmptyForced("progress");
  const xp = config.level ? XP_FOR_LEVEL[config.level] : empty ? 0 : st.xp;
  return sendJson(
    ctx.res,
    200,
    progressResponse({
      userId: ctx.who.userId,
      classId,
      xp,
      history: st.history && !empty,
      extraAttempts: empty ? [] : st.attempts,
    }),
  );
}

// ---------------------------------------------------------------------------

export const APOLLO_ROUTES = [
  ["GET", /^\/apollo\/concepts$/, listConcepts],
  ["GET", /^\/apollo\/problems$/, listProblems],
  ["GET", /^\/apollo\/progress$/, progress],
  ["POST", /^\/apollo\/sessions$/, startSession],
  ["POST", /^\/apollo\/sessions\/from_hoot$/, startFromHoot],
  ["GET", new RegExp(`${SESSION_PATH}$`), readSession],
  ["POST", new RegExp(`${SESSION_PATH}/chat/stream$`), chatStream],
  ["POST", new RegExp(`${SESSION_PATH}/chat$`), chatBlocking],
  ["POST", new RegExp(`${SESSION_PATH}/done$`), done],
  ["POST", new RegExp(`${SESSION_PATH}/retry$`), retry],
  ["POST", new RegExp(`${SESSION_PATH}/next$`), nextProblem],
  ["POST", new RegExp(`${SESSION_PATH}/restart_problem$`), restartProblem],
  ["POST", new RegExp(`${SESSION_PATH}/end$`), endSession],
];
