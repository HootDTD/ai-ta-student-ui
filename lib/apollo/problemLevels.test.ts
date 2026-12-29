import { describe, expect, test } from "vitest";
import { emptyNotice, openElsewhere, pickLevel, problemRows } from "./problemLevels";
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
const rowsFor = (over: Partial<StagePicker> = {}, level: ApolloStage = 2) =>
  problemRows(P, picker(over), { conceptId: CONCEPT, level });
const rowA = (over: Partial<StagePicker> = {}, level: ApolloStage = 2) => rowsFor(over, level).find((r) => r.problem.id === "a")!;
const line = (over: Partial<StagePicker>, stage: ApolloStage) => rowA(over).levels.find((l) => l.stage === stage)!;
const attempt = (over: Partial<StagePicker>, stage: ApolloStage) => rowA(over).attempts.find((a) => a.stage === stage);
const ids = (over: Partial<StagePicker>, level?: ApolloStage) => rowsFor(over, level).map((r) => r.problem.id);

describe("where the slider stands", () => {
  test("the student's own choice, then the linked level, then the suggestion, then the lowest served", () => {
    expect(pickLevel(picker(), 5, 3)).toBe(5);
    expect(pickLevel(picker(), null, 3)).toBe(3);
    expect(pickLevel(picker())).toBe(2);
    expect(pickLevel(picker({ available: [3, 4] }))).toBe(3);
  });

  test("a level the course does not serve is never where it stands", () => {
    expect(pickLevel(picker({ available: [1, 2] }), 5, 4)).toBe(2);
    expect(pickLevel(picker({ available: [1, 4] }), 5, 4)).toBe(4);
  });
});

describe("which problems are listed", () => {
  test("every problem some available level offers is listed, in backend order, however much was done", () => {
    const done = everywhere([]);
    expect(ids({ offered: { 1: ["c"], 5: ["a"] }, done: { a: ALL, c: ALL } })).toEqual(["a", "c"]);
    expect(ids({ offered: done })).toEqual([]);
  });

  test("the chosen level never hides a problem", () => {
    const offered = { 1: ["c"], 5: ["a"] };
    for (const level of ALL) expect(ids({ offered }, level)).toEqual(["a", "c"]);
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
    expect([row.open, row.progress]).toEqual([false, null]);
    expect(row.attempts.map((a) => a.label)).toEqual(["Guided"]);
  });
});

describe("what was done on a problem", () => {
  test("nothing, then every finished or started level in order", () => {
    expect([rowA().progress, rowA().attempts]).toEqual([null, []]);
    expect(rowA({ done: { a: [3, 1] }, started: { a: [2] } }).attempts.map((a) => a.label)).toEqual([
      "Walkthrough",
      "Guided",
      "Coached",
    ]);
  });

  test("the open problem says its level and keeps its earlier attempts", () => {
    const [row] = rowsFor({ resume: open({ stage: 3 }), done: { b: [1] }, started: { b: [3] } });
    expect(row.progress).toBe("In progress: Coached");
    expect(row.attempts.map((a) => a.label)).toEqual(["Walkthrough"]);
  });

  test("a grade shows at Teach Apollo and Exam only, as a word that says it is a grade, never a letter or score", () => {
    const grade = { score: 90, letter: "A", band: "advanced" as const };
    const grades = Object.fromEntries(ALL.map((s) => [s, { a: grade }]));
    const row = rowA({ done: { a: ALL }, grades });
    expect(row.attempts.map((a) => [a.label, a.band])).toEqual([
      ["Walkthrough", null],
      ["Guided", null],
      ["Coached", null],
      ["Teach Apollo · graded Advanced", "advanced"],
      ["Exam · graded Advanced", "advanced"],
    ]);
    expect(row.levels.map((l) => l.state)).toEqual([
      "Already attempted",
      "Already attempted",
      "Already attempted",
      "Already attempted · graded Advanced",
      "Already attempted · graded Advanced",
    ]);
    expect(JSON.stringify(row)).not.toMatch(/90|"A"/);
  });
});

describe("the main button", () => {
  test("continues the open session, wherever the slider stands", () => {
    const [row] = rowsFor({ resume: open({ stage: 3 }), done: { b: [5] } }, 1);
    expect(row.primary).toEqual({ label: "Continue Coached", stage: 3, resumes: true });
    expect(row.note).toBeNull();
  });

  test("starts the chosen level, whatever was done before", () => {
    expect(rowA({}, 1).primary).toEqual({ label: "Start Walkthrough", stage: 1, resumes: false });
    expect(rowA({ done: { a: [5] } }, 1).primary.label).toBe("Start Walkthrough");
    expect(rowA({ started: { a: [4] } }, 4).primary.label).toBe("Start Teach Apollo");
    expect(rowA({}, 5).note).toBeNull();
  });

  test("says again at a level already finished", () => {
    expect(rowA({ done: { a: [5] } }, 5).primary.label).toBe("Exam again");
  });

  test("a problem without the chosen level takes the next harder one it has, else the hardest easier, and says so", () => {
    const up = rowA({ offered: { 4: ["a"], 5: ["a"] } }, 1);
    expect([up.primary.label, up.note]).toEqual(["Start Teach Apollo", "No Walkthrough for this problem yet."]);
    const down = rowA({ offered: { 1: ["a"], 2: ["a"] } }, 5);
    expect([down.primary.label, down.note]).toEqual(["Start Guided", "No Exam for this problem yet."]);
  });
});

describe("the level lines", () => {
  test("one line per available level that offers the problem, and the rest named as not written", () => {
    const row = rowA({ available: [1, 3, 4], offered: { 1: ["a"], 2: ["a"], 3: ["b"], 4: ["a"] } });
    expect(row.levels.map((l) => l.stage)).toEqual([1, 4]);
    expect(row.missing).toBe("Coached isn’t written for this problem yet.");
    expect(rowA({ offered: { 4: ["a"], 5: ["a"] } }).missing).toBe(
      "Walkthrough, Guided and Coached aren’t written for this problem yet.",
    );
    expect(rowA().missing).toBeNull();
  });

  test("the open level has its line even if nothing offers it", () => {
    const [row] = rowsFor({ offered: { 4: ["b"] }, resume: open() });
    expect(row.levels.map((l) => [l.stage, l.state, l.action])).toEqual([
      [2, "In progress", "Continue"],
      [4, null, "Start"],
    ]);
    expect(row.missing).toBe("Walkthrough, Coached and Exam aren’t written for this problem yet.");
  });

  test("an attempted level offers Do again, an untouched one Start", () => {
    const over = { done: { a: [1] as ApolloStage[] }, started: { a: [3] as ApolloStage[] } };
    expect([1, 2, 3, 4].map((s) => [line(over, s as ApolloStage).state, line(over, s as ApolloStage).action])).toEqual([
      ["Already attempted", "Do again"],
      [null, "Start"],
      ["Already attempted", "Do again"],
      [null, "Start"],
    ]);
  });
});

describe("looking back at an attempt", () => {
  const graded = (feedback: string | null) => ({ a: { score: 60, letter: "C", band: "intermediate" as const, feedback } });

  test("a stored session is a link, worded by level", () => {
    const over = { done: { a: [1, 2, 5] as ApolloStage[] }, sessions: { a: { 1: 11, 5: 15 } } };
    expect(attempt(over, 1)?.view).toEqual({ kind: "link", label: "View what you did", sessionId: 11 });
    expect(attempt(over, 5)?.view).toEqual({ kind: "link", label: "View feedback", sessionId: 15 });
    expect(attempt(over, 2)?.view).toBeNull();
  });

  test("Teach Apollo and Exam feedback without a session opens in place", () => {
    const over = { done: { a: [2, 4] as ApolloStage[] }, grades: { 4: graded("Good."), 2: graded("Hidden.") } };
    expect(attempt(over, 4)?.view).toEqual({ kind: "feedback", label: "View feedback", band: "intermediate", feedback: "Good." });
    expect(attempt(over, 2)?.view).toBeNull();
  });

  test("blank feedback and no session leaves nothing to view", () => {
    const done = { a: [4] as ApolloStage[] };
    expect(attempt({ done, grades: { 4: graded("  ") } }, 4)?.view).toBeNull();
    expect(attempt({ done, grades: { 4: graded(null) } }, 4)?.view).toBeNull();
  });

  test("a level never worked has nothing to look back at, whatever the payload holds", () => {
    expect(attempt({ grades: { 4: graded("Good.") }, sessions: { a: { 1: 11 } } }, 4)).toBeUndefined();
    expect(rowA({ sessions: { a: { 1: 11 } } }).attempts).toEqual([]);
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
    return openElsewhere(problemRows(P, p, { conceptId: CONCEPT, level: 2 }), p, { concepts, conceptId: CONCEPT, difficulty: "intro" });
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
