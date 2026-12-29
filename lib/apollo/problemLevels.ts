// The rules of the staged problem list: which problems it shows, what each says and which levels it offers.

import type { ApolloDifficulty } from "./api";
import { bandLabel, resolveBand, type ProficiencyBand } from "./bands";
import { STAGE_NAMES, type ApolloStage, type StagePicker } from "./stages";

export type LevelView =
  | { kind: "link"; label: string; sessionId: number }
  | { kind: "feedback"; label: string; band: ProficiencyBand | null; feedback: string };

/** A level the student started or finished on a problem, as the row's status line says it. */
export interface Attempt {
  stage: ApolloStage;
  /** "Guided", or "Teach Apollo · graded Advanced" at a graded level. */
  label: string;
  band: ProficiencyBand | null;
  view: LevelView | null;
}

export interface LevelLine {
  stage: ApolloStage;
  state: string | null;
  action: "Start" | "Do again" | "Continue";
}

export interface ProblemRow<T> {
  problem: T;
  open: boolean;
  /** "In progress: Guided" on the open problem. */
  progress: string | null;
  /** Every other level worked on it, lowest first. */
  attempts: Attempt[];
  primary: { label: string; stage: ApolloStage; resumes: boolean };
  /** Why the main button is not the chosen level. */
  note: string | null;
  levels: LevelLine[];
  /** The served levels this problem has no script for. */
  missing: string | null;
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

/** Where the slider stands: the student's own choice, else the level a link asked for, else Hoot's suggestion. */
export function pickLevel(picker: StagePicker, chosen?: ApolloStage | null, linked?: ApolloStage): ApolloStage {
  const served = (s?: ApolloStage | null): s is ApolloStage => !!s && picker.available.includes(s);
  if (served(chosen)) return chosen;
  if (served(linked)) return linked;
  return served(picker.recommended.stage) ? picker.recommended.stage : picker.available[0];
}

/** The offered level nearest the chosen one: the next harder, else the hardest easier. `offered` is ascending. */
const nearest = (offered: ApolloStage[], level: ApolloStage) =>
  offered.includes(level) ? level : (offered.find((s) => s > level) ?? offered[offered.length - 1]);

const listed = (names: string[]) =>
  names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;

export function problemRows<T extends { id: string }>(
  problems: T[],
  picker: StagePicker,
  { conceptId, level }: { conceptId: number; level: ApolloStage },
): ProblemRow<T>[] {
  const rows = problems.flatMap((problem): ProblemRow<T>[] => {
    const code = problem.id;
    const resume = picker.resume?.problem_id === code && picker.resume.concept_id === conceptId ? picker.resume : null;
    const offered = ascending(picker.available.filter((s) => picker.offered[s]?.includes(code)));
    if (!resume && !offered.length) return [];
    const done = picker.done[code] ?? [];
    const attempted = ascending([...done, ...(picker.started[code] ?? [])]);
    const stage = resume ? resume.stage : nearest(offered, level);
    const name = STAGE_NAMES[stage];
    const label = resume ? `Continue ${name}` : done.includes(stage) ? `${name} again` : `Start ${name}`;

    const attempts = attempted
      .filter((s) => s !== resume?.stage)
      .map((s): Attempt => {
        const { band, word } = gradeAt(picker, s, code);
        return {
          stage: s,
          label: word ? `${STAGE_NAMES[s]} · graded ${word}` : STAGE_NAMES[s],
          band,
          view: viewOf(picker, s, code),
        };
      });

    const levels = ascending(resume ? [...offered, resume.stage] : offered).map((s): LevelLine => {
      const current = resume?.stage === s;
      const tried = attempted.includes(s);
      const { word } = gradeAt(picker, s, code);
      let state: string | null = null;
      if (current) state = "In progress";
      else if (tried) state = word ? `Already attempted · graded ${word}` : "Already attempted";
      return { stage: s, state, action: current ? "Continue" : tried ? "Do again" : "Start" };
    });

    const absent = picker.available.filter((s) => !offered.includes(s) && s !== resume?.stage).map((s) => STAGE_NAMES[s]);
    return [
      {
        problem,
        open: !!resume,
        progress: resume ? `In progress: ${name}` : null,
        attempts,
        primary: { label, stage, resumes: !!resume },
        note: !resume && stage !== level ? `No ${STAGE_NAMES[level]} for this problem yet.` : null,
        levels,
        missing: absent.length
          ? `${listed(absent)} ${absent.length > 1 ? "aren\u2019t" : "isn\u2019t"} written for this problem yet.`
          : null,
      },
    ];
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
