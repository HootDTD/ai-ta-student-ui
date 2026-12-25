// Practice stage state, script and replies, and its snapshot fields (stages 1 to 3).
//
// Every session walks the same three steps. `sess.practice` is the wire object;
// `sess.run` and `sess.claimed` are the mock's own bookkeeping.

import { config } from "../lib/config.mjs";
import { CIT } from "./citations.mjs";
import { progressEnvelope } from "./done-reports.mjs";

const r = String.raw;

const STEPS = [
  {
    name: "Write the formula",
    instruction: r`Write integration by parts for this integral: $\int u\,dv = uv - \int v\,du$. Say which part is $u$ and which is $dv$.`,
    mistake: "Picking u so that du is no simpler than u.",
    worked: r`Take $u = x$ and $dv = e^x\,dx$.`,
    cite: CIT.calcText261,
  },
  {
    name: "Put in the values",
    instruction: r`Find $du$ and $v$, then put all four into the formula.`,
    mistake: "Losing the minus sign in front of the second integral.",
    worked: r`$du = dx$ and $v = e^x$, so the integral is $x e^x - \int e^x\,dx$.`,
    cite: CIT.week3Slides,
  },
  {
    name: "Simplify the result",
    instruction: "Do the last integral and write the final answer.",
    mistake: "Dropping the constant of integration.",
    worked: r`$x e^x - e^x + C$.`,
    cite: CIT.calcText261,
  },
];

export function newPracticeState(stage, finished = false) {
  // Guided lists every step up front; the others reveal names as they are reached.
  const listed = stage === 2 || finished;
  return {
    rev: 0,
    stage,
    started_stage: stage,
    opened: finished,
    finished,
    awaiting: finished ? null : "open",
    steps: listed ? STEPS.map(({ name }, i) => ({ index: i + 1, name, status: finished ? "own" : "todo" })) : [],
    hints: { used: 0, limit: stage === 3 ? 3 : null },
    next_hint: null,
    can_ask_hint: false,
    can_drop_down: stage > 1 && !finished,
    pending: null,
  };
}

export function practiceRun(sess) {
  // A session that started finished was never awarded, so it shows the stage's base XP.
  const xp = sess.practice.finished ? 10 * sess.practice.stage : 0;
  sess.run ??= { misses: 0, mistakes: [], notReady: false, xp, repeat: false, progress: null };
  return sess.run;
}

export function messageId(sess, turnIndex) {
  // The same id the snapshot gives the row.
  return sess.id * 1000 + turnIndex;
}

/** The `practice` object as served: `pending` and `in_flight` are read off the session. */
export function practiceView(sess) {
  const last = sess.messages.at(-1);
  const pending =
    last?.role === "student" && !sess.practice.finished
      ? { message_id: messageId(sess, last.turn_index), action: "answer" }
      : null;
  return { ...sess.practice, pending, in_flight: Boolean(sess.claimed) };
}

/** A stored recap; readiness and a zero-XP progress read are worked out when served. */
export function recapView(sess) {
  const { practice } = sess;
  const run = practiceRun(sess);
  const clean = practice.steps.every((s) => s.status === "own");
  const up = config.stages.find((s) => s > practice.stage);
  const stored = run.progress ?? progressEnvelope(0, 0);
  return {
    stage: practice.stage,
    started_stage: practice.started_stage,
    steps: practice.steps.map(({ index, name, status }) => ({ index, name, outcome: status })),
    mistakes: run.mistakes,
    next: {
      stage: clean ? (up ?? practice.stage) : practice.stage,
      reason_code: clean ? "clean_run" : "needed_help",
      reason: clean ? "You finished without help." : "One more run through this stage will help it stick.",
      harder: false,
      ready: !run.notReady,
      not_ready_reason: run.notReady ? "Practice isn't ready for these problems yet." : null,
    },
    xp_earned: run.xp,
    repeat: run.repeat,
    progress: {
      ...stored,
      xp_earned: 0,
      xp_before: stored.xp_after,
      level_before: stored.level_after,
      level_up: false,
    },
  };
}

export function practiceSnapshot(sess) {
  const practice = practiceView(sess);
  return practice.finished ? { practice, recap: recapView(sess) } : { practice };
}

const current = (sess) => sess.practice.steps.find((s) => s.status === "current");

function enter(sess, i) {
  const { steps } = sess.practice;
  let step = steps.find((s) => s.index === i + 1);
  if (!step) steps.push((step = { index: i + 1, name: STEPS[i].name, status: "todo" }));
  step.status = "current";
  practiceRun(sess).misses = 0;
  const { name, instruction, mistake, cite } = STEPS[i];
  return {
    content: `## Step ${i + 1}: ${name}\n\n${instruction} ${cite.label}\n\nWatch out: ${mistake}`,
    citations: [cite],
  };
}

/** Close the step in play and move on, or finish after the last one. */
function close(sess, outcome, lead) {
  const step = current(sess);
  step.status = outcome;
  if (step.index < STEPS.length) {
    const next = enter(sess, step.index);
    return { content: `${lead}\n\n${next.content}`, citations: next.citations };
  }
  Object.assign(sess.practice, { finished: true, awaiting: null, can_drop_down: false });
  return { content: `${lead}\n\nThat's the whole problem. Your recap is below.`, citations: [] };
}

export function finishAll(sess) {
  if (!sess.practice.opened) openAttempt(sess);
  let reply;
  while (!sess.practice.finished) reply = close(sess, "own", "That's right.");
  return reply;
}

export function openAttempt(sess) {
  Object.assign(sess.practice, { opened: true, awaiting: "answer" });
  return enter(sess, 0);
}

/** What Hoot says to an answer. The mock reads magic words, not maths: no word means right. */
export function answerStep(sess, words) {
  const run = practiceRun(sess);
  const step = current(sess);
  const { instruction, mistake, worked, cite } = STEPS[step.index - 1];
  const say = (content, citations = []) => ({ content, citations });
  if (words.has("notready")) run.notReady = true;
  if (words.has("oos")) return say("Let's stay on this problem. Where are you with this step?");
  if (words.has("half")) return say("I could only read part of that. Which value are you giving me for this step?");
  if (words.has("early")) {
    return say(`That belongs to a later step, so I'll hold on to it. For now: ${instruction}`);
  }
  if (words.has("cite")) {
    return say(
      `It comes from the product rule, run backwards ${CIT.calcText261.label}. The slides work this exact shape ${CIT.week3Slides.label}.`,
      [CIT.calcText261, CIT.week3Slides],
    );
  }
  if (words.has("finish")) return finishAll(sess);
  if (words.has("wrong")) {
    run.misses += 1;
    if (!run.mistakes.includes(mistake)) run.mistakes.push(mistake);
    if (run.misses === 1) {
      return say(`Not yet. Look again at how you set this step up ${cite.label}. Try once more.`, [cite]);
    }
    return close(sess, "shown", `Here is that step worked out: ${worked}`);
  }
  return close(sess, "own", "That's right.");
}
