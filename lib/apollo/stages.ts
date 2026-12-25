// The Apollo stages: names, the wire shapes the backend sends for them, and the
// rule for what the problem list shows. Type imports only, so node tests can load it.

import type {
  ApolloApiError,
  ApolloDifficulty,
  ApolloProblemGrade,
  ApolloSessionState,
  DoneResponse,
  ProgressEnvelope,
} from "./api";

export type ApolloStage = 1 | 2 | 3 | 4 | 5;

export const STAGE_NAMES: Record<ApolloStage, string> = {
  1: "Walkthrough",
  2: "Guided",
  3: "Coached",
  4: "Teach Apollo",
  5: "Exam",
};

export const STAGE_DESCRIPTIONS: Record<ApolloStage, string> = {
  1: "Hoot gives you each step, formula and input. You compute and report.",
  2: "Hoot lists the step names. You pick the formula and inputs, say why, and compute.",
  3: "You state a plan and work it. Hoot checks each step.",
  4: "You teach the solution to Apollo and answer its follow-up questions.",
  5: "You write one complete explanation, with no help until the end.",
};

export interface StageResume {
  session_id: number;
  stage: ApolloStage;
  problem_id: string;
  concept_id: number;
  difficulty: ApolloDifficulty;
}

export interface StagePicker {
  available: ApolloStage[];
  recommended: { stage: ApolloStage; reason_code: string; reason: string; harder: boolean };
  finished: ApolloStage[];
  /** Keyed by stage; problem codes. */
  offered: Partial<Record<ApolloStage, string[]>>;
  /** Keyed by problem code. */
  done: Record<string, ApolloStage[]>;
  started: Record<string, ApolloStage[]>;
  grades: Partial<Record<ApolloStage, Record<string, ApolloProblemGrade>>>;
  /** Only for stages whose `offered` list is empty. */
  empty?: Partial<
    Record<
      ApolloStage,
      { reason_code: string; reason: string; topup_queued: boolean; other_difficulties: ApolloDifficulty[] }
    >
  >;
  resume?: StageResume;
}

export interface StageClosed {
  reason_code: "replaced" | "problem_withdrawn" | "ended_by_student";
  reason: string;
}

export interface PracticeView {
  rev: number;
  stage: ApolloStage;
  started_stage: ApolloStage;
  opened: boolean;
  finished: boolean;
  awaiting: "open" | "plan" | "answer" | null;
  /** `misses` is the tries used on a step; absent from an older backend. */
  steps: Array<{ index: number; name: string; status: "own" | "hint" | "shown" | "current" | "todo"; misses?: number }>;
  hints: { used: number; limit: number | null };
  next_hint: "nudge" | "formula" | "step" | null;
  can_ask_hint: boolean;
  can_drop_down: boolean;
  pending: { message_id: number; action: "open" | "answer" | "hint" | "more_help" } | null;
  /** A turn is running on the server. Absent reads as false. */
  in_flight?: boolean;
}

export interface StageRecap {
  stage: ApolloStage;
  started_stage: ApolloStage;
  steps: Array<{ index: number; name: string; outcome: "own" | "hint" | "shown" }>;
  mistakes: string[];
  next: {
    stage: ApolloStage;
    reason_code: string;
    reason: string;
    harder: boolean;
    ready: boolean;
    not_ready_reason: string | null;
  };
  xp_earned: number;
  repeat: boolean;
  progress?: ProgressEnvelope;
}

export interface ExamSnapshot {
  state: "writing" | "grading" | "graded";
}

export type ExamReport = Pick<
  DoneResponse,
  "rubric" | "diagnostic_narrative" | "coverage" | "topics" | "feedback" | "number_note"
>;

/** A session payload without `stage` is Teach Apollo. */
export function sessionStage(state: { stage?: ApolloStage }): ApolloStage {
  return state.stage ?? 4;
}

export function visibleProblems<T extends { id: string }>(
  problems: T[],
  picker: StagePicker,
  stage: ApolloStage,
): T[] {
  const offered = picker.offered[stage] ?? [];
  return problems.filter((p) => offered.includes(p.id));
}

/** The start the recap offers one level up, as the problem list would, or null for none. */
export function nextLevel(picker: StagePicker, stage: ApolloStage): { stage: ApolloStage; problemId: string } | null {
  const up = (stage + 1) as ApolloStage;
  if (!picker.available.includes(up)) return null;
  const offered = picker.offered[up] ?? [];
  const problemId =
    offered.find((code) => !picker.done[code]?.length && !picker.started[code]?.length) ??
    // Finishing the same problem at the same level again is left to the student to choose in the list.
    offered.find((code) => !picker.done[code]?.includes(up));
  return problemId ? { stage: up, problemId } : null;
}

type StageMark =
  | { kind: "grade"; grade: ApolloProblemGrade }
  | { kind: "finished" }
  | { kind: "tried" };

export function stageMark(picker: StagePicker, stage: ApolloStage, code: string): StageMark | null {
  // Practice stages never show a grade, whatever the payload holds.
  const grade = stage >= 4 ? picker.grades[stage]?.[code] : undefined;
  if (grade) return { kind: "grade", grade };
  if (picker.done[code]?.includes(stage)) return { kind: "finished" };
  if (picker.started[code]?.includes(stage)) return { kind: "tried" };
  return null;
}

/** The recommendation preselects only while nothing the course still serves is selected. */
export function initialStage(picker: StagePicker, selected?: ApolloStage): ApolloStage {
  return selected && picker.available.includes(selected) ? selected : picker.recommended.stage;
}

/** What a stage view (stages other than 4) is given by the session page. */
export interface ApolloStageViewProps {
  sessionId: number;
  state: ApolloSessionState;
  /** Re-reads the snapshot; rejects if the read fails. */
  reload: () => Promise<void>;
  /** A failure lands in `error`. */
  startStage: (stage: ApolloStage, problemId?: string) => Promise<void>;
  onEnd: () => void;
  onBackToProblems: () => void;
  /** Call when the student sends or submits, and when a recap or report first shows. */
  onConversationAction: () => void;
  /** Call after practice XP or an Exam grade. */
  onProgressChanged: () => void;
  busy: boolean;
  error: ApolloApiError | Error | null;
  onDismissError: () => void;
}

type SessionResult = Pick<ApolloSessionState, "recap" | "report">;

function hasResult(state: SessionResult): boolean {
  return !!state.recap || !!state.report;
}

/** A finished recap or report stays readable after its session ends. */
export function showsEndedView(state: SessionResult & Pick<ApolloSessionState, "status">): boolean {
  return state.status === "ended" && !hasResult(state);
}

export function endedSentence(state: Pick<ApolloSessionState, "closed">): string {
  return state.closed?.reason ?? "You've ended this Apollo session.";
}
