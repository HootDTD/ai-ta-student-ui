// Exam endpoints (stage 5). These win over APOLLO_ROUTES in mock-backend.mjs,
// but do not add a /done route here: the Done handler calls `examDone`.

import { apolloError } from "../lib/apollo-errors.mjs";
import { sendErr } from "../lib/apollo-session.mjs";

export const EXAM_ROUTES = [];

export async function examDone(ctx) {
  return sendErr(ctx.res, apolloError("stage_not_available"));
}
