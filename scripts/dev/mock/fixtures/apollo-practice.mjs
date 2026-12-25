// Practice stage state, script and replies, and its snapshot fields (stages 1 to 3).
//
// Every session walks the same three steps. `sess.practice` is the wire object;
// `sess.run` and `sess.claimed` are the mock's own bookkeeping: each action
// changes `sess.run` and `refresh` rebuilds the wire object from it.

import { config } from "../lib/config.mjs";
import { CIT } from "./citations.mjs";
import { HOOT_ANSWERS } from "./hoot-answers.mjs";
import { progressEnvelope } from "./done-reports.mjs";

const r = String.raw;

const STEPS = [
  {
    name: "Write the formula",
    instruction: r`Write integration by parts for this integral: $\int u\,dv = uv - \int v\,du$. Say which part is $u$ and which is $dv$.`,
    mistake: "Picking u so that du is no simpler than u.",
    nudge: "You need a rule that undoes the product rule.",
    formula: "integration by parts",
    worked: r`Take $u = x$ and $dv = e^x\,dx$.`,
    cite: CIT.calcText261,
  },
  {
    name: "Put in the values",
    instruction: r`Find $du$ and $v$, then put all four into the formula.`,
    mistake: "Losing the minus sign in front of the second integral.",
    nudge: "Differentiate one part and integrate the other.",
    formula: "the integration by parts formula",
    worked: r`$du = dx$ and $v = e^x$, so the integral is $x e^x - \int e^x\,dx$.`,
    cite: CIT.week3Slides,
  },
  {
    name: "Simplify the result",
    instruction: "Do the last integral and write the final answer.",
    mistake: "Dropping the constant of integration.",
    nudge: "You need the basic integral of an exponential.",
    formula: "the exponential rule",
    worked: r`$x e^x - e^x + C$.`,
    cite: CIT.calcText261,
  },
];

const HINT_LIMIT = 3;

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
    steps: listed ? STEPS.map(({ name }, i) => ({ index: i + 1, name, status: finished ? "own" : "todo", misses: 0 })) : [],
    hints: { used: 0, limit: stage === 3 ? HINT_LIMIT : null },
    next_hint: null,
    can_ask_hint: false,
    can_drop_down: false,
    pending: null,
  };
}

export function practiceRun(sess) {
  const { finished, stage } = sess.practice;
  // A session that started finished was never awarded, so it shows the stage's base XP.
  sess.run ??= {
    steps: STEPS.map(() => ({
      outcome: finished ? "own" : null,
      misses: 0,
      nudged: false,
      revealed: false,
      reasonOwed: false,
      ownRoute: false,
    })),
    current: null,
    /** Closed steps, in the order they were closed. */
    done: finished ? STEPS.map((_, i) => i) : [],
    planStated: false,
    finalOwed: false,
    hintsUsed: 0,
    mistakes: [],
    notReady: false,
    xp: finished ? 10 * stage : 0,
    repeat: false,
    progress: null,
  };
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

/** The steps finished by the final answer without a hint are one row. */
function recapRows(run) {
  const rows = run.steps.map((s, i) => ({ name: s.ownRoute ? "Your own route" : STEPS[i].name, outcome: s.outcome }));
  const first = run.steps.findIndex((s) => s.ownRoute);
  return rows.filter((_, i) => !run.steps[i].ownRoute || i === first).map((row, i) => ({ index: i + 1, ...row }));
}

/** A stored recap; readiness and a zero-XP progress read are worked out when served. */
export function recapView(sess) {
  const { practice } = sess;
  const run = practiceRun(sess);
  const rows = recapRows(run);
  const clean = rows.every((r) => r.outcome === "own");
  const up = config.stages.find((s) => s > practice.stage);
  const stored = run.progress ?? progressEnvelope(0, 0);
  return {
    stage: practice.stage,
    started_stage: practice.started_stage,
    steps: rows,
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

const say = (content, citations = []) => ({ content, citations });
const firstUndone = (run) => run.steps.findIndex((s) => !s.outcome);

/** The step a hint would be for: none once only its reason is owed. */
function hintTarget(run, stage) {
  if (stage === 3) return run.steps.findIndex((s) => !s.outcome && !s.reasonOwed);
  return stage === 2 && !run.steps[run.current].reasonOwed ? run.current : -1;
}

/** "nudge" or "step", then "formula", then nothing more for this step. */
function hintLevel(step, stage) {
  if (!step) return null;
  if (!step.nudged) return stage === 3 ? "step" : "nudge";
  return step.revealed ? null : "formula";
}

function listSteps(run, stage) {
  const row = (i, index = i + 1) => ({
    index,
    name: STEPS[i].name,
    status: run.steps[i].outcome ?? (i === run.current ? "current" : "todo"),
    misses: run.steps[i].misses,
  });
  // Coached names only closed steps, numbered as they were closed.
  if (stage === 3) return run.done.map((i, n) => row(i, n + 1));
  const all = STEPS.map((_, i) => row(i));
  return stage === 2 ? all : all.filter((s) => s.status !== "todo");
}

/** Rebuild the wire object after an action. */
function refresh(sess) {
  const { practice } = sess;
  const run = practiceRun(sess);
  const { stage, finished } = practice;
  const next = finished ? null : hintLevel(run.steps[hintTarget(run, stage)], stage);
  const limit = stage === 3 ? HINT_LIMIT : null;
  Object.assign(practice, {
    opened: true,
    awaiting: finished ? null : stage === 3 && !run.planStated ? "plan" : "answer",
    steps: listSteps(run, stage),
    hints: { used: run.hintsUsed, limit },
    next_hint: next,
    can_ask_hint: next !== null && (limit === null || run.hintsUsed < limit),
    can_drop_down: stage > 1 && !finished,
  });
}

/** Make step `i` the one in play and say what Hoot says on reaching it. */
function enter(sess, i) {
  practiceRun(sess).current = i;
  const { name, instruction, mistake, cite } = STEPS[i];
  const head = `## Step ${i + 1}: ${name}`;
  if (sess.practice.stage === 2) {
    return say(`${head}\n\nWhich formula and inputs would you use here, why, and what do you get? ${cite.label}`, [cite]);
  }
  return say(`${head}\n\n${instruction} ${cite.label}\n\nWatch out: ${mistake}`, [cite]);
}

function mark(run, i, outcome) {
  const step = run.steps[i];
  step.outcome = outcome === "own" && (step.nudged || step.revealed) ? "hint" : outcome;
  step.reasonOwed = false;
  run.done.push(i);
}

function finish(sess, lead) {
  sess.practice.finished = true;
  practiceRun(sess).current = null;
  return say(`${lead}\n\nThat's the whole problem. Your recap is below.`);
}

/** Close step `i` and move on, or finish after the last one. */
function close(sess, i, outcome, lead) {
  const run = practiceRun(sess);
  mark(run, i, outcome);
  const next = firstUndone(run);
  if (next < 0) return finish(sess, lead);
  if (sess.practice.stage === 3) return say(`${lead} **${STEPS[i].name}** is done.`);
  const entered = enter(sess, next);
  return say(`${lead}\n\n${entered.content}`, entered.citations);
}

/** Coached: the final answer closes every step left. */
function closeByFinal(sess) {
  const run = practiceRun(sess);
  run.steps.forEach((step, i) => {
    if (step.outcome) return;
    mark(run, i, "own");
    step.ownRoute = step.outcome === "own";
  });
  return finish(sess, "That's the right final answer.");
}

export function finishAll(sess) {
  if (!sess.practice.opened) openAttempt(sess);
  const run = practiceRun(sess);
  run.steps.forEach((step, i) => step.outcome || mark(run, i, "own"));
  const reply = finish(sess, "That's right.");
  refresh(sess);
  return reply;
}

export function openAttempt(sess) {
  const reply =
    sess.practice.stage === 3 ? say("Before you start: how will you approach this problem?") : enter(sess, 0);
  refresh(sess);
  return reply;
}

/** Spend the next hint level on step `i`, which must have one. */
function takeHint(run, i, stage) {
  const step = run.steps[i];
  const { name, nudge, formula } = STEPS[i];
  const level = hintLevel(step, stage);
  run.hintsUsed += 1;
  if (level === "formula") {
    step.revealed = true;
    return `The formula to use is **${formula}**.`;
  }
  step.nudged = true;
  return level === "step" ? `Next: **${name}**. ${nudge}` : nudge;
}

export function giveHint(sess) {
  const run = practiceRun(sess);
  const { stage } = sess.practice;
  const i = hintTarget(run, stage);
  const left = stage !== 3 || run.hintsUsed < HINT_LIMIT;
  if (!left || !hintLevel(run.steps[i], stage)) {
    return say("I have no further hint here. If you're still stuck, use “I need more help”.");
  }
  const reply = { ...say(takeHint(run, i, stage)), step: i + 1 };
  refresh(sess);
  return reply;
}

export function moreHelp(sess) {
  const run = practiceRun(sess);
  sess.practice.stage -= 1;
  sess.stage = sess.practice.stage;
  for (const step of run.steps) if (!step.outcome) step.misses = 0;
  const entered = enter(sess, firstUndone(run));
  const name = sess.stage === 2 ? "Guided" : "Walkthrough";
  refresh(sess);
  return say(`We'll go on in ${name}.\n\n${entered.content}`, entered.citations);
}

function miss(sess, i) {
  const run = practiceRun(sess);
  const { stage } = sess.practice;
  const step = run.steps[i];
  const { mistake, worked, cite } = STEPS[i];
  step.misses += 1;
  if (!run.mistakes.includes(mistake)) run.mistakes.push(mistake);
  if (stage === 3) {
    return step.misses === 1
      ? say(`Not yet. A usual mistake here: ${mistake}`)
      : say("Still not right. Ask for a hint, or use “I need more help”.");
  }
  if (step.misses > 1) return close(sess, i, "shown", `Here is that step worked out: ${worked}`);
  if (stage === 2) {
    const hint = hintLevel(step, stage) ? takeHint(run, i, stage) : "";
    return say(`Not yet. A usual mistake here: ${mistake}\n\n${hint}`);
  }
  return say(`Not yet. Look again at how you set this step up ${cite.label}. Try once more.`, [cite]);
}

function judge(sess, words) {
  const run = practiceRun(sess);
  const { stage } = sess.practice;
  if (words.has("oos")) return say("Let's stay on this problem. Where are you with this step?");
  if (words.has("half")) return say("I could only read part of that. Which value are you giving me for this step?");
  if (words.has("early")) return say("That belongs to a later step, so I'll hold on to it.");
  if (words.has("cite")) {
    return say(
      `It comes from the product rule, run backwards ${CIT.calcText261.label}. The slides work this exact shape ${CIT.week3Slides.label}.`,
      [CIT.calcText261, CIT.week3Slides],
    );
  }
  if (words.has("long")) return say(HOOT_ANSWERS.stress.body, HOOT_ANSWERS.stress.citations);
  if (words.has("finish")) return finishAll(sess);
  if (stage === 3 && !run.planStated) {
    run.planStated = true;
    if (words.has("badplan")) {
      return say("The method you describe won't reach the answer. Say your plan again, or start working.");
    }
    if (!words.has("final")) return say("That plan gets you there. Work your first step.");
  }
  if (words.has("route")) return say("I can't check this step on your route; I'll check your final answer.");
  const i = stage === 3 ? firstUndone(run) : run.current;
  if (words.has("wrong")) return miss(sess, i);
  if (stage > 1 && words.has("noreason")) {
    run.steps[i].reasonOwed = true;
    run.finalOwed = words.has("final");
    return say("That's right. Why does it work?");
  }
  if (stage === 3 && (words.has("final") || run.finalOwed)) return closeByFinal(sess);
  return close(sess, i, "own", "That's right.");
}

/** What Hoot says to an answer. The mock reads magic words, not maths: no word means right. */
export function answerStep(sess, words) {
  if (words.has("notready")) practiceRun(sess).notReady = true;
  const reply = judge(sess, words);
  refresh(sess);
  return reply;
}
