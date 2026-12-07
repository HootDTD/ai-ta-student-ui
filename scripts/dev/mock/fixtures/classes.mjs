// Classes, personas and invite codes.
//
// GET /my-classes rows are `{ id, slug, name, subject_name }`
// (ai-ta-backend/server.py, "/my-classes").

export const CLASSES = [
  { id: 101, slug: "calc-2-fall", name: "Calculus II", subject_name: "Calculus 2" },
  { id: 102, slug: "fluid-mechanics", name: "Fluid Mechanics", subject_name: "Fluid Mechanics" },
  { id: 103, slug: "macro-101", name: "Macroeconomics", subject_name: "Macroeconomics" },
  // 60-character name: exercises the truncating class switcher.
  {
    id: 104,
    slug: "calc-2-engineering-evening",
    name: "MATH 1052 Calculus II for Engineering Students (Evening Sec)",
    subject_name: "Calculus 2",
  },
  // Enrolled, but nothing teachable yet: Apollo browse shows its empty state.
  { id: 105, slug: "linear-algebra", name: "Linear Algebra", subject_name: "Linear Algebra" },
  // Every /apollo/* call for this class answers 403 "Forbidden for this course".
  { id: 199, slug: "archived-physics", name: "Physics I (archived)", subject_name: "Physics" },
];

export const CLASS_BY_ID = new Map(CLASSES.map((c) => [c.id, c]));

/**
 * A persona is chosen by the local part of the sign-in email
 * (maya@anything, new@anything, ...). Any other email gets `maya`.
 *
 *   classes        ids returned by /my-classes
 *   history        true: seeded Hoot chats, Apollo grades and progress
 *   classesError   /my-classes answers 500
 *   classesHangMs  /my-classes waits this long (the client gives up at 8 s)
 */
export const PERSONAS = {
  maya: { classes: [101, 102, 103, 104, 105, 199], history: true },
  // Enrolled everywhere, but has never used the product: no chats, no
  // attempts, level 1 with 0 XP.
  new: { classes: [101, 102, 103], history: false },
  // Exactly one class (the dropdown has a single row).
  solo: { classes: [101], history: true },
  // Not enrolled anywhere.
  nobody: { classes: [], history: false },
  // /my-classes fails.
  broken: { classes: [101], history: false, classesError: true },
  // /my-classes hangs past the client's 8 s abort.
  slow: { classes: [101], history: false, classesHangMs: 9500 },
};

export function personaFor(name) {
  return PERSONAS[name] ? name : "maya";
}

/** GET /invite-links/resolve/{code} and POST /invite-links/redeem/{code}. */
export const INVITES = {
  GOOD101: { search_space_id: 101, course_name: "Calculus II", role: "student" },
  FLUIDS: { search_space_id: 102, course_name: "Fluid Mechanics", role: "student" },
  TEACHER1: { search_space_id: 101, course_name: "Calculus II", role: "teacher" },
  // Resolves after 3 s, so "Checking your invite…" can be looked at.
  SLOW: { search_space_id: 103, course_name: "Macroeconomics", role: "student", delayMs: 3000 },
  // Resolves fine, then the redeem call fails.
  NOREDEEM: { search_space_id: 101, course_name: "Calculus II", role: "student", redeemFails: true },
};
