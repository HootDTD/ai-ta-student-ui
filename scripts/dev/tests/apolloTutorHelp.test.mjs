import test from "node:test";
import assert from "node:assert/strict";
import { STAGE_NAMES } from "../../../lib/apollo/stages.ts";
import { composerPrompt, dropControl, helpHeld, hintBudget, hintControl, stepList } from "../../../lib/apollo/tutorHelp.ts";

const view = (extra = {}) => ({
  stage: 2,
  awaiting: "answer",
  steps: [],
  hints: { used: 0, limit: null },
  next_hint: "nudge",
  can_ask_hint: true,
  can_drop_down: true,
  ...extra,
});
const STEPS = [
  { index: 1, name: "a", status: "own" },
  { index: 2, name: "b", status: "hint" },
  { index: 3, name: "c", status: "shown" },
  { index: 4, name: "d", status: "current" },
  { index: 5, name: "e", status: "todo" },
];

test("the hint label follows next_hint and the number left", () => {
  assert.equal(hintControl(view()), "Get a hint");
  assert.equal(hintControl(view({ next_hint: "formula" })), "Name the formula");
  assert.equal(hintControl(view({ stage: 3, next_hint: "step" })), "Hint: what to do next");
  assert.equal(
    hintControl(view({ stage: 3, next_hint: "step", hints: { used: 1, limit: 3 } })),
    "Hint: what to do next (2 left)",
  );
});

test("no control when the backend says the action is not allowed", () => {
  assert.equal(hintControl(view({ can_ask_hint: false })), null);
  assert.equal(hintControl(view({ next_hint: null })), null);
  assert.equal(dropControl(view({ can_drop_down: false }), STAGE_NAMES), null);
});

test("the confirm text names the stage below and says it will count as that stage", () => {
  assert.deepEqual(dropControl(view({ stage: 3 }), STAGE_NAMES), {
    label: "I need more help",
    question:
      "This moves you from Coached to Guided for the rest of this problem, and it will count as Guided.",
    confirmLabel: "Move to Guided",
    cancelLabel: "Stay in Coached",
  });
  const toWalkthrough = dropControl(view({ stage: 2 }), STAGE_NAMES);
  assert.match(toWalkthrough.question, /from Guided to Walkthrough .* count as Walkthrough\.$/);
});

test("the composer asks for what the turn awaits", () => {
  assert.equal(composerPrompt(view({ stage: 3, awaiting: "plan" })), "How will you approach this problem?");
  assert.equal(composerPrompt(view()), "Say which formula and inputs you would use, why, and what you get…");
  assert.equal(composerPrompt(view({ stage: 3 })), "Show your next step…");
  assert.equal(composerPrompt(view({ stage: 1 })), "Answer, or ask about this step…");
});

test("Guided lists every step, Coached only what was sent", () => {
  const guided = stepList(view({ steps: STEPS }));
  assert.equal(guided.title, "Steps");
  assert.deepEqual(
    guided.rows.map((r) => r.word),
    ["Done", "Done", "Shown", "Current", "To do"],
  );
  const coached = stepList(view({ stage: 3, steps: STEPS.slice(0, 2) }));
  assert.equal(coached.title, "Steps so far");
  assert.deepEqual(
    coached.rows.map((r) => [r.index, r.name]),
    [
      [1, "a"],
      [2, "b"],
    ],
  );
});

test("copy never says band or level, and shows no score or percentage", () => {
  const copy = [1, 2, 3].flatMap((stage) => {
    const practice = view({ stage, steps: STEPS, hints: { used: 1, limit: stage === 3 ? 3 : null } });
    return [
      ...["nudge", "formula", "step"].map((next_hint) => hintControl({ ...practice, next_hint })),
      ...(stage > 1 ? Object.values(dropControl(practice, STAGE_NAMES)) : []),
      composerPrompt(practice),
      composerPrompt({ ...practice, awaiting: "plan" }),
      stepList(practice).title,
      ...stepList(practice).rows.map((r) => r.word),
    ];
  });
  for (const line of copy) assert.doesNotMatch(line, /\bband\b|\blevel\b|\bscore\b|%/i);
});

test("Coached shows how many hints are left, down to none, and no other stage has a budget", () => {
  assert.equal(hintBudget({ hints: { used: 0, limit: 3 } }), "Hints: 3 of 3 left");
  assert.equal(hintBudget({ hints: { used: 3, limit: 3 } }), "Hints: 0 of 3 left");
  assert.equal(hintBudget({ hints: { used: 1, limit: null } }), null);
});

test("tries used show on the current step only, and nothing when the count is absent", () => {
  const rows = (steps) => stepList(view({ steps })).rows.map((r) => r.tries);
  const all = (misses) => STEPS.map((s) => ({ ...s, misses }));
  assert.deepEqual(rows(all(2)), [undefined, undefined, undefined, "2 tries", undefined]);
  assert.deepEqual(rows(all(1)), [undefined, undefined, undefined, "1 try", undefined]);
  for (const steps of [all(0), STEPS]) assert.deepEqual(rows(steps), Array(5).fill(undefined));
});

test("help is held, with its reason, while a saved answer waits for a reply", () => {
  const saved = view({ pending: { message_id: 7, action: "answer" }, in_flight: false });
  assert.equal(helpHeld(saved, false), "Help is off until your last answer gets a reply.");
});

test("help is not held for that reason with nothing saved, or while the reply is on its way", () => {
  const pending = { message_id: 7, action: "answer" };
  assert.equal(helpHeld(view({ pending: null, in_flight: false }), false), null);
  assert.equal(helpHeld(view({ pending, in_flight: true }), false), null);
  assert.equal(helpHeld(view({ pending, in_flight: false }), true), null);
});
