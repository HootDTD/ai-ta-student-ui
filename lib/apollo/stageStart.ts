// Start the next session from inside a session view. Stage views use only this.

import { startSession, type ApolloDifficulty, type ApolloSessionState } from "./api";
import type { ApolloStage } from "./stages";

export async function startStageFromSnapshot(
  state: ApolloSessionState,
  stage: ApolloStage,
  problemId?: string,
): Promise<number> {
  if (state.concept_id == null || !state.problem) {
    throw new Error("This session is missing its problem. Go back to the problems to start another one.");
  }
  const res = await startSession(
    state.search_space_id,
    state.concept_id,
    state.problem.difficulty as ApolloDifficulty,
    problemId,
    stage,
  );
  return res.session_id;
}
