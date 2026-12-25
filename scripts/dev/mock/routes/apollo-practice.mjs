// Practice stage turns (stages 1 to 3). These win over APOLLO_ROUTES in mock-backend.mjs.
//
//   POST /apollo/sessions/{id}/practice/turn          JSON
//   POST /apollo/sessions/{id}/practice/turn/stream   SSE
//
// `hint` and `more_help` (Guided and Coached only) store no student message;
// `more_help` moves the session down one stage.
//
// An answer is right unless a magic word says otherwise:
//   /wrong          a miss; in Walkthrough and Guided the second one on a step
//                   shows the worked line, and in Guided the first gives the next hint
//   /noreason       Guided and Coached: right, but Hoot asks why; the next answer closes it
//   /badplan        Coached, first answer: the plan won't work
//   /route          Coached: a step Hoot can't check
//   /final          Coached: the right final answer, so the problem finishes
//   /half           half-read, so Hoot asks again
//   /early          a value for a later step
//   /oos            off topic
//   /cite           a question, answered with two sources
//   /long           a 450-word reply with headings, a table and display maths
//   /finish         close every step, so this turn carries the recap
//   /notready       with the finishing turn: the recap's next stage is not ready
//   /slow           a 20 s turn (practice.in_flight is true meanwhile)
//   /err <code>     refuse the turn with a stage error code. tutor_unavailable keeps
//                   the message (retry then succeeds); session_closed and
//                   problem_withdrawn really close (/__mock/reset undoes it)
//   /drop           the connection drops before the reply; the turn still finishes
//   /drop-after-reply  the reply frame arrives, then the connection drops
//   /lost           the connection drops and nothing was stored
// A failed `open` has no message to carry a word: use
// /__mock/set?fail=/apollo/sessions/<id>/practice:tutor_unavailable.

import { apolloError, canonicalErrorCode } from "../lib/apollo-errors.mjs";
import { config, parseMagic } from "../lib/config.mjs";
import { delay, openSse, readJson, sendJson } from "../lib/http.mjs";
import { SESSION_PATH, loadSession, pushMessage, sendErr } from "../lib/apollo-session.mjs";
import { state, student } from "../lib/state.mjs";
import { sleep } from "../lib/util.mjs";
import { progressEnvelope } from "../fixtures/done-reports.mjs";
import {
  answerStep,
  finishAll,
  giveHint,
  messageId,
  moreHelp,
  openAttempt,
  practiceRun,
  practiceView,
  recapView,
} from "../fixtures/apollo-practice.mjs";

const MAX_MESSAGE = 8000;
const WORKING = [
  ["checking", "Checking your work…", 500],
  ["sources", "Finding it in your course materials…", 700],
  ["writing", "Writing back…", 900],
  ["verifying", "Checking the reply…", 300],
];
/** Real time, not scaled: a socket destroyed at once takes the unsent frames with it. */
const FLUSH_MS = 50;
/** Magic words that only fail a send, so a retry of that message ignores them. */
const FAILURES = ["err", "drop", "drop-after-reply", "lost"];

function jsonSink(res) {
  return {
    frame() {},
    reply() {},
    fail: (err) => sendErr(res, err),
    complete: (payload) => sendJson(res, 200, payload),
    drop: () => res.socket?.destroy(),
  };
}

function sseSink(req, res) {
  let sse;
  const open = () => (sse ??= openSse(req, res));
  const frame = (event, data) => open().frame(event, { event, ...data });
  return {
    frame,
    reply: (reply) => frame("reply", { reply }),
    fail({ status, body }) {
      frame("error", { status, body, message: body.message });
      open().end();
    },
    complete(payload) {
      frame("complete", { payload });
      open().end();
    },
    drop: () => open().drop(),
  };
}

/** What the backend refuses before it claims the turn, or null. */
function refusal(sess, action, rev) {
  const { practice } = sess;
  if (practice.finished) return "practice_finished";
  if (sess.claimed) return "practice_turn_in_progress";
  if (rev !== practice.rev) return "practice_turn_conflict";
  if (action === "open") return null;
  if (!practice.opened) return "action_not_allowed";
  if (practice.stage === 1 && (action === "hint" || action === "more_help")) return "action_not_allowed";
  if (action === "retry" && !practiceView(sess).pending) return "practice_turn_conflict";
  return null;
}

/** An error body as the backend fills it for this session. */
function failure(sess, code, studentMessage = null) {
  return apolloError(code, {
    sessionId: sess.id,
    practice: practiceView(sess),
    recap: sess.practice.finished ? recapView(sess) : null,
    studentMessage,
  });
}

function release(sess) {
  sess.claimed = false;
  sess.practice.rev += 1;
}

/** `/err <code>`: put the session in the state that code describes. */
function provoke(sess, code) {
  if (code === "practice_turn_conflict") sess.practice.rev += 1;
  if (code === "practice_turn_in_progress") {
    sess.claimed = true;
    void delay(4000).then(() => release(sess));
  }
  if (code === "practice_finished") {
    finishAll(sess);
    sess.practice.rev += 1;
  }
  if (code === "session_closed") sess.status = "ended";
  if (code === "problem_withdrawn") config.withdrawn = sess.problemId;
}

/** The completing turn: XP once, recorded on the session. */
function award(sess, persona) {
  const run = practiceRun(sess);
  run.repeat = [...state.sessions.values()].some(
    (s) => s !== sess && s.persona === persona && s.problemId === sess.problemId && s.stage === sess.stage && s.run?.progress,
  );
  run.xp = Math.round(10 * sess.practice.stage * (run.repeat ? 0.25 : 1));
  const st = student(persona);
  run.progress = progressEnvelope(st.xp, run.xp);
  st.xp += run.xp;
}

function payloadFor(sess, row) {
  const reply = { id: messageId(sess, row.turn_index), content: row.content, citations: row.citations };
  return { reply, practice: practiceView(sess) };
}

async function turn(ctx, id, sink) {
  const sess = await loadSession(ctx, id);
  if (!sess) return;
  const { action, message, rev } = await readJson(ctx.req);
  if (sess.stage > 3) return sendErr(ctx.res, apolloError("wrong_stage_route"));
  if (sess.status === "ended") return sendErr(ctx.res, apolloError("session_closed"));
  if (sess.problemId === config.withdrawn) return sendErr(ctx.res, apolloError("problem_withdrawn"));
  const text = action === "answer" ? String(message ?? "") : "";
  if (action === "answer" && !text.trim()) return sendErr(ctx.res, apolloError("empty_message"));
  if (text.length > MAX_MESSAGE) return sendErr(ctx.res, apolloError("message_too_long"));

  // A second `open` replays the stored opening, whatever its rev.
  if (action === "open" && sess.practice.opened) {
    const payload = payloadFor(sess, sess.messages.find((m) => m.action === "open") ?? { turn_index: 0, content: "", citations: [] });
    sink.frame("received", { session_id: sess.id });
    sink.reply(payload.reply);
    return sink.complete(payload);
  }

  const refused = refusal(sess, action, rev);
  if (refused) return sink.fail(failure(sess, refused));
  const source = action === "retry" ? sess.messages.at(-1).content : text;
  const { words } = parseMagic(source);
  if (action === "retry") for (const word of FAILURES) words.delete(word);
  if (words.has("lost")) return ctx.res.socket?.destroy();
  const code = words.has("err") ? canonicalErrorCode(words.get("err")) : null;
  if (code && code !== "tutor_unavailable") {
    provoke(sess, code);
    return sink.fail(failure(sess, code));
  }

  sess.claimed = true;
  sess.practice.rev += 1;
  if (action === "answer") pushMessage(sess, { role: "student", content: text });
  const asked = action === "answer" ? sess.messages.at(-1) : null;
  sink.frame("received", { session_id: sess.id });
  if (words.has("drop")) {
    await sleep(FLUSH_MS);
    sink.drop();
  }
  for (const [stage, copy, ms] of WORKING) {
    sink.frame("working", { stage, message: copy });
    await delay(words.has("slow") ? 5000 : ms);
  }
  if (code) {
    release(sess);
    const stored = asked && { id: messageId(sess, asked.turn_index), turn_index: asked.turn_index };
    return sink.fail(failure(sess, code, stored));
  }

  const play = { open: openAttempt, hint: giveHint, more_help: moreHelp }[action];
  const said = play ? play(sess) : answerStep(sess, words);
  // Coached rows carry a step number only when a hint names the step.
  const step = sess.practice.stage === 3 ? undefined : (practiceRun(sess).current ?? practiceRun(sess).done.at(-1)) + 1;
  pushMessage(sess, {
    role: "apollo",
    intent: "hoot_tutor",
    step,
    ...said,
    action: action === "retry" ? "answer" : action,
  });
  release(sess);
  if (sess.practice.finished) award(sess, sess.persona);
  const payload = payloadFor(sess, sess.messages.at(-1));
  if (sess.practice.finished) payload.recap = { ...recapView(sess), progress: practiceRun(sess).progress };
  sink.reply(payload.reply);
  if (words.has("drop-after-reply")) {
    await sleep(FLUSH_MS);
    return sink.drop();
  }
  return sink.complete(payload);
}

export const PRACTICE_ROUTES = [
  ["POST", new RegExp(`${SESSION_PATH}/practice/turn$`), (ctx, id) => turn(ctx, id, jsonSink(ctx.res))],
  ["POST", new RegExp(`${SESSION_PATH}/practice/turn/stream$`), (ctx, id) => turn(ctx, id, sseSink(ctx.req, ctx.res))],
];
