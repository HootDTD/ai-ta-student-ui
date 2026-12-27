import { describe, expect, test } from "vitest";
import { emptyNotice, openElsewhere, problemRows } from "./problemLevels";
import type { ApolloStage, StagePicker, StageResume } from "./stages";

const ALL: ApolloStage[] = [1, 2, 3, 4, 5];
const CONCEPT = 14;
const P = [{ id: "a" }, { id: "b" }, { id: "c" }];

const everywhere = (codes: string[], levels = ALL) => Object.fromEntries(levels.map((s) => [s, codes]));
const picker = (over: Partial<StagePicker> = {}): StagePicker => ({
  available: ALL,
  recommended: { stage: 2, reason_code: "clean_run", reason: "", harder: false },
  finished: [],
  offered: everywhere(["a", "b", "c"]),
  done: {},
  started: {},
  grades: {},
  ...over,
});
const open = (over: Partial<StageResume> = {}): StageResume => ({
  session_id: 9,
  stage: 2,
  problem_id: "b",
  concept_id: CONCEPT,
  difficulty: "intro",
  ...over,
});
const rowsFor = (over: Partial<StagePicker> = {}, linked?: ApolloStage) =>
  problemRows(P, picker(over), { conceptId: CONCEPT, linked });
const rowA = (over: Partial<StagePicker> = {}, linked?: ApolloStage) => rowsFor(over, linked).find((r) => r.problem.id === "a")!;
const line = (over: Partial<StagePicker>, stage: ApolloStage) => rowA(over).levels.find((l) => l.stage === stage)!;
const ids = (over: Partial<StagePicker>) => rowsFor(over).map((r) => r.problem.id);

describe("which problems are listed", () => {
  test("every problem some available level offers is listed, in backend order, however much was done", () => {
    const done = everywhere([]);
    expect(ids({ offered: { 1: ["c"], 5: ["a"] }, done: { a: ALL, c: ALL } })).toEqual(["a", "c"]);
    expect(ids({ offered: done })).toEqual([]);
  });

  test("a level the course does not serve offers nothing", () => {
    expect(ids({ available: [4], offered: { 1: ["a"], 4: ["b"] } })).toEqual(["b"]);
  });

  test("the open problem comes first and is listed even when no level offers it", () => {
    expect(ids({ offered: { 4: ["a", "c"] }, resume: open() })).toEqual(["b", "a", "c"]);
  });

  test("an open session of another concept neither lists nor marks a problem", () => {
    const rows = rowsFor({ offered: { 4: ["a"] }, resume: open({ concept_id: 99 }) });
    expect(rows.map((r) => [r.problem.id, r.open])).toEqual([["a", false]]);
  });

  test("a started problem without an open session is attempted, not in progress", () => {
    const row = rowA({ started: { a: [2] } });
    expect(row.open).toBe(false);
    expect(row.status).toBe("Already attempted: Guided");
  });
});

describe("the status line", () => {
  test("untouched, then every finished or started level in order", () => {
    expect(rowA().status).toBe("Not started");
    expect(rowA({ done: { a: [3, 1] }, started: { a: [2] } }).status).toBe("Already attempted: Walkthrough, Guided, Coached");
  });

  test("the open level replaces the history", () => {
    const [row] = rowsFor({ resume: open({ stage: 3 }), done: { b: [1] } });
    expect(row.status).toBe("In progress: Coached");
  });

  test("a grade word shows at Teach Apollo and Exam only, never a letter or score", () => {
    const grade = { score: 90, letter: "A", band: "advanced" as const };
    const grades = Object.fromEntries(ALL.map((s) => [s, { a: grade }]));
    const row = rowA({ done: { a: ALL }, grades });
    expect(row.status).toBe("Already attempted: Walkthrough, Guided, Coached, Teach Apollo (Advanced), Exam (Advanced)");
    expect(row.levels.map((l) => l.state)).toEqual([
      "Already attempted",
      "Already attempted",
      "Already attempted",
      "Already attempted · Advanced",
      "Already attempted · Advanced",
    ]);
    expect(JSON.stringify(row)).not.toMatch(/90|"A"/);
  });
});

describe("the main button", () => {
  test("continues the open session", () => {
    const [row] = rowsFor({ resume: open({ stage: 3 }), done: { b: [5] } });
    expect(row.primary).toEqual({ label: "Continue Coached", stage: 3, resumes: true });
  });

  test("starts the lowest offered level above the highest finished one", () => {
    expect(rowA({ done: { a: [1, 3] } }).primary).toEqual({ label: "Start Teach Apollo", stage: 4, resumes: false });
    expect(rowA({ done: { a: [2] }, offered: { 1: ["a"], 5: ["a"] } }).primary.label).toBe("Start Exam");
  });

  test("with nothing above, repeats the highest offered level if finished, else starts it", () => {
    expect(rowA({ done: { a: [5] } }).primary.label).toBe("Exam again");
    expect(rowA({ done: { a: [5] }, offered: { 1: ["a"], 2: ["a"] } }).primary.label).toBe("Start Guided");
  });

  test("an untouched problem takes the linked level, then the recommended one, then the lowest offered", () => {
    expect(rowA({}, 5).primary.label).toBe("Start Exam");
    expect(rowA({ offered: { 1: ["a"], 2: ["a"] } }, 5).primary.label).toBe("Start Guided");
    expect(rowA({ offered: { 3: ["a"], 4: ["a"] } }).primary.label).toBe("Start Coached");
    expect(rowA({ available: [1, 3] }, 5).primary.label).toBe("Start Walkthrough");
  });

  test("a problem started but never finished falls to the recommendation, not the link", () => {
    expect(rowA({ started: { a: [4] } }, 5).primary.label).toBe("Start Guided");
  });
});

describe("the level lines", () => {
  test("one line per available level that offers the problem", () => {
    const row = rowA({ available: [1, 3, 4], offered: { 1: ["a"], 2: ["a"], 3: ["b"], 4: ["a"] } });
    expect(row.levels.map((l) => l.stage)).toEqual([1, 4]);
  });

  test("the open level has its line even if nothing offers it", () => {
    const [row] = rowsFor({ offered: { 4: ["b"] }, resume: open() });
    expect(row.levels.map((l) => [l.stage, l.state, l.action])).toEqual([
      [2, "In progress", "Continue"],
      [4, null, "Start"],
    ]);
  });

  test("an attempted level offers Do again, an untouched one Start, and the suggestion is marked", () => {
    const over = { done: { a: [1] as ApolloStage[] }, started: { a: [3] as ApolloStage[] } };
    expect([1, 2, 3, 4].map((s) => [line(over, s as ApolloStage).state, line(over, s as ApolloStage).action])).toEqual([
      ["Already attempted", "Do again"],
      ["Suggested next", "Start"],
      ["Already attempted", "Do again"],
      [null, "Start"],
    ]);
  });
});

describe("looking back at an attempt", () => {
  const graded = (feedback: string | null) => ({ a: { score: 60, letter: "C", band: "intermediate" as const, feedback } });

  test("a stored session is a link, worded by level", () => {
    const over = { done: { a: [1, 5] as ApolloStage[] }, sessions: { a: { 1: 11, 5: 15 } } };
    expect(line(over, 1).view).toEqual({ kind: "link", label: "View what you did", sessionId: 11 });
    expect(line(over, 5).view).toEqual({ kind: "link", label: "View feedback", sessionId: 15 });
    expect(line(over, 2).view).toBeNull();
  });

  test("Teach Apollo and Exam feedback without a session opens in place", () => {
    const over = { done: { a: [4] as ApolloStage[] }, grades: { 4: graded("Good."), 2: graded("Hidden.") } };
    expect(line(over, 4).view).toEqual({ kind: "feedback", label: "View feedback", band: "intermediate", feedback: "Good." });
    expect(line(over, 2).view).toBeNull();
  });

  test("blank feedback and no session leaves nothing to view", () => {
    expect(line({ grades: { 4: graded("  ") } }, 4).view).toBeNull();
    expect(line({ grades: { 4: graded(null) } }, 4).view).toBeNull();
  });
});

describe("an empty difficulty", () => {
  const entry = (reason_code: string, other_difficulties: StageResume["difficulty"][]) => ({
    reason_code,
    reason: `because ${reason_code}`,
    topup_queued: false,
    other_difficulties,
  });

  test("the first reason that is not about practice is shown, with every other difficulty", () => {
    const empty = {
      1: entry("all_practiced", ["hard"]),
      2: entry("no_script", ["standard", "hard"]),
      3: entry("no_problems", []),
    };
    expect(emptyNotice(picker({ empty }), "intro")).toEqual({ reason: "because no_script", difficulties: ["hard", "standard"] });
  });

  test("having practised everything is never the reason shown", () => {
    expect(emptyNotice(picker({ empty: { 4: entry("all_practiced", []) } }), "hard")).toEqual({
      reason: "No hard problems for this concept yet — try another difficulty.",
      difficulties: [],
    });
  });
});

describe("a problem open somewhere else", () => {
  const concepts = [{ concept_id: CONCEPT, display_name: "Parts" }, { concept_id: 15, display_name: "Series" }];
  const away = (resume?: StageResume) => {
    const p = picker({ resume });
    return openElsewhere(problemRows(P, p, { conceptId: CONCEPT }), p, { concepts, conceptId: CONCEPT, difficulty: "intro" });
  };

  test("nothing without an open session, or when its row is on screen", () => {
    expect(away()).toBeNull();
    expect(away(open())).toBeNull();
  });

  test("names the other concept, the other difficulty of this one, or neither", () => {
    expect(away(open({ concept_id: 15, problem_id: "z", stage: 4 }))).toEqual({
      sessionId: 9,
      label: "Continue Teach Apollo",
      where: "Series",
    });
    expect(away(open({ problem_id: "z", difficulty: "hard" }))?.where).toBe("hard problems");
    expect(away(open({ concept_id: 77, problem_id: "z" }))?.where).toBe("another concept");
  });
});
