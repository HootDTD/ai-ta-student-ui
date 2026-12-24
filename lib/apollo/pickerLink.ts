// The link that opens the problem picker on a concept and stage. Type imports only, so node tests can load it.

import type { ApolloDifficulty } from "./api";
import type { ApolloStage } from "./stages";

export interface PickerTarget {
  conceptId: number;
  stage?: ApolloStage;
  difficulty?: ApolloDifficulty;
}

export function pickerHref({
  classId,
  conceptId,
  stage,
  difficulty,
}: {
  classId: number;
  conceptId: number | null | undefined;
  stage?: ApolloStage;
  /** As a session snapshot carries it; `pickerTarget` drops an unknown one. */
  difficulty?: string;
}): string {
  const params = new URLSearchParams({ class: String(classId) });
  if (conceptId != null) {
    params.set("concept", String(conceptId));
    if (stage) params.set("stage", String(stage));
    if (difficulty) params.set("difficulty", difficulty);
  }
  return `/apollo?${params}`;
}

export function pickerTarget(params: { get(name: string): string | null }): PickerTarget | null {
  const concept = params.get("concept") ?? "";
  if (!/^[1-9]\d*$/.test(concept)) return null;
  const target: PickerTarget = { conceptId: Number(concept) };
  const stage = params.get("stage") ?? "";
  if (/^[1-5]$/.test(stage)) target.stage = Number(stage) as ApolloStage;
  const difficulty = params.get("difficulty");
  if (difficulty === "intro" || difficulty === "standard" || difficulty === "hard") target.difficulty = difficulty;
  return target;
}
