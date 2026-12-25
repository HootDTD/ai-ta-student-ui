// The help controls and copy of the practice view, read off the PracticeView.
// Type imports only, so node tests can load it; stage names are passed in.

import type { ApolloStage, PracticeView } from "./stages";

const HINT_LABELS: Record<NonNullable<PracticeView["next_hint"]>, string> = {
  nudge: "Get a hint",
  formula: "Name the formula",
  step: "Hint: what to do next",
};

const STEP_WORDS: Record<PracticeView["steps"][number]["status"], string> = {
  current: "Current",
  own: "Done",
  hint: "Done",
  shown: "Shown",
  todo: "To do",
};

/** The hint button's label, or null for no button. */
export function hintControl({ can_ask_hint, next_hint, hints }: PracticeView): string | null {
  if (!can_ask_hint || !next_hint) return null;
  const left = hints.limit === null ? "" : ` (${hints.limit - hints.used} left)`;
  return HINT_LABELS[next_hint] + left;
}

/** The hint budget in words, or null for a stage without one. */
export function hintBudget({ hints }: PracticeView): string | null {
  return hints.limit === null ? null : `Hints: ${Math.max(hints.limit - hints.used, 0)} of ${hints.limit} left`;
}

/** "I need more help" and what it asks before moving down a stage. */
export function dropControl(
  { can_drop_down, stage }: PracticeView,
  names: Record<ApolloStage, string>,
): { label: string; question: string; confirmLabel: string; cancelLabel: string } | null {
  if (!can_drop_down) return null;
  const from = names[stage];
  const to = names[(stage - 1) as ApolloStage];
  return {
    label: "I need more help",
    question: `This moves you from ${from} to ${to} for the rest of this problem, and it will count as ${to}.`,
    confirmLabel: `Move to ${to}`,
    cancelLabel: `Stay in ${from}`,
  };
}

/**
 * Why the hint and "I need more help" are off while the student's saved message has no reply: the backend
 * drops that message if either is used first. Null while a turn is running, which disables them anyway.
 */
export function helpHeld({ pending, in_flight }: PracticeView, sending: boolean): string | null {
  return pending && !in_flight && !sending ? "Help is off until your last answer gets a reply." : null;
}

export function composerPrompt({ awaiting, stage }: PracticeView): string {
  if (awaiting === "plan") return "How will you approach this problem?";
  if (stage === 2) return "Say which formula and inputs you would use, why, and what you get…";
  if (stage === 3) return "Show your next step…";
  return "Answer, or ask about this step…";
}

export function stepList({ stage, steps }: PracticeView) {
  return {
    title: stage === 2 ? "Steps" : "Steps so far",
    rows: steps.map((step) => ({
      ...step,
      word: STEP_WORDS[step.status],
      tries: step.status === "current" && step.misses ? `${step.misses} ${step.misses === 1 ? "try" : "tries"}` : undefined,
    })),
  };
}
