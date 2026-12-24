// Practice stage state and its snapshot fields (stages 1 to 3).

const STEPS = ["Write the formula", "Put in the values", "Simplify the result"];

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
    steps: listed ? STEPS.map((name, i) => ({ index: i + 1, name, status: finished ? "own" : "todo" })) : [],
    hints: { used: 0, limit: stage === 3 ? 3 : null },
    next_hint: null,
    can_ask_hint: false,
    can_drop_down: stage > 1 && !finished,
    pending: null,
  };
}

export function practiceSnapshot(sess) {
  const practice = sess.practice;
  if (!practice.finished) return { practice };
  const next = practice.stage + 1;
  return {
    practice,
    recap: {
      stage: practice.stage,
      started_stage: practice.started_stage,
      steps: practice.steps.map(({ index, name }) => ({ index, name, outcome: "own" })),
      mistakes: ["Dropping the constant of integration."],
      next: {
        stage: next,
        reason_code: "clean_run",
        reason: "You finished without help.",
        harder: false,
        ready: true,
        not_ready_reason: null,
      },
      xp_earned: practice.stage * 10,
      repeat: false,
    },
  };
}
