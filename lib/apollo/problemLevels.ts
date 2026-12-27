// The rules of the staged problem list: which problems it shows, what each says and which levels it offers.

import type { ApolloDifficulty } from "./api";
import { bandLabel, resolveBand, type ProficiencyBand } from "./bands";
import { STAGE_NAMES, type ApolloStage, type StagePicker } from "./stages";

export type LevelView =
  | { kind: "link"; label: string; sessionId: number }
  | { kind: "feedback"; label: string; band: ProficiencyBand | null; feedback: string };

export interface LevelLine {
  stage: ApolloStage;
  state: string | null;
  action: "Start" | "Do again" | "Continue";
  view: LevelView | null;
}

export interface ProblemRow<T> {
  problem: T;
  open: boolean;
  status: string;
  primary: { label: string; stage: ApolloStage; resumes: boolean };
  levels: LevelLine[];
}

const ascending = (stages: ApolloStage[]) => [...new Set(stages)].sort((a, b) => a - b);

/** The band word of a graded level; practice levels never have one, whatever the payload holds. */
function gradeAt(picker: StagePicker, stage: ApolloStage, code: string) {
  const grade = stage >= 4 ? picker.grades[stage]?.[code] : undefined;
  const band = grade ? resolveBand(grade) : null;
  return { band, word: band ? bandLabel(band) : null, feedback: grade?.feedback?.trim() ? grade.feedback : null };
}

function viewOf(picker: StagePicker, stage: ApolloStage, code: string): LevelView | null {
  const label = stage <= 3 ? "View what you did" : "View feedback";
  const sessionId = picker.sessions?.[code]?.[stage];
  if (sessionId) return { kind: "link", label, sessionId };
  const { band, feedback } = gradeAt(picker, stage, code);
  return feedback ? { kind: "feedback", label, band, feedback } : null;
}

/** The level the main button starts. `offered` is ascending and not empty. */
function suggest(picker: StagePicker, offered: ApolloStage[], done: ApolloStage[], attempted: boolean, linked?: ApolloStage) {
  if (done.length) {
    const highest = Math.max(...done);
    return offered.find((s) => s > highest) ?? offered[offered.length - 1];
  }
  if (!attempted && linked && offered.includes(linked)) return linked;
  return offered.includes(picker.recommended.stage) ? picker.recommended.stage : offered[0];
}

export function problemRows<T extends { id: string }>(
  problems: T[],
  picker: StagePicker,
  { conceptId, linked }: { conceptId: number; linked?: ApolloStage },
): ProblemRow<T>[] {
  const rows = problems.flatMap((problem): ProblemRow<T>[] => {
    const code = problem.id;
    const resume = picker.resume?.problem_id === code && picker.resume.concept_id === conceptId ? picker.resume : null;
    const offered = ascending(picker.available.filter((s) => picker.offered[s]?.includes(code)));
    if (!resume && !offered.length) return [];
    const done = picker.done[code] ?? [];
    const attempted = ascending([...done, ...(picker.started[code] ?? [])]);
    const stage = resume ? resume.stage : suggest(picker, offered, done, attempted.length > 0, linked);
    const name = STAGE_NAMES[stage];
    const label = resume ? `Continue ${name}` : done.includes(stage) ? `${name} again` : `Start ${name}`;

    let status = "Not started";
    if (resume) status = `In progress: ${name}`;
    else if (attempted.length) {
      const said = attempted.map((s) => {
        const { word } = gradeAt(picker, s, code);
        return word ? `${STAGE_NAMES[s]} (${word})` : STAGE_NAMES[s];
      });
      status = `Already attempted: ${said.join(", ")}`;
    }

    const levels = ascending(resume ? [...offered, resume.stage] : offered).map((s): LevelLine => {
      const current = resume?.stage === s;
      const tried = attempted.includes(s);
      let state: string | null = null;
      if (current) state = "In progress";
      else if (tried) state = ["Already attempted", gradeAt(picker, s, code).word].filter(Boolean).join(" · ");
      else if (!resume && s === stage) state = "Suggested next";
      return { stage: s, state, action: current ? "Continue" : tried ? "Do again" : "Start", view: viewOf(picker, s, code) };
    });

    return [{ problem, open: !!resume, status, primary: { label, stage, resumes: !!resume }, levels }];
  });
  return rows.sort((a, b) => Number(b.open) - Number(a.open));
}

/** What an empty list says, and the difficulties that do have something. */
export function emptyNotice(picker: StagePicker, difficulty: ApolloDifficulty) {
  const entries = picker.available.flatMap((s) => picker.empty?.[s] ?? []);
  return {
    reason:
      entries.find((e) => e.reason_code !== "all_practiced")?.reason ??
      `No ${difficulty} problems for this concept yet — try another difficulty.`,
    difficulties: [...new Set(entries.flatMap((e) => e.other_difficulties))],
  };
}

/** The open session when its problem is not on this list, and where it is. */
export function openElsewhere(
  rows: ProblemRow<unknown>[],
  picker: StagePicker,
  here: {
    concepts: { concept_id: number; display_name: string }[];
    conceptId: number;
    difficulty: ApolloDifficulty;
  },
) {
  const { resume } = picker;
  if (!resume || rows.some((r) => r.open)) return null;
  const where =
    resume.concept_id === here.conceptId && resume.difficulty !== here.difficulty
      ? `${resume.difficulty} problems`
      : (here.concepts.find((c) => c.concept_id === resume.concept_id)?.display_name ?? "another concept");
  return { sessionId: resume.session_id, label: `Continue ${STAGE_NAMES[resume.stage]}`, where };
}
