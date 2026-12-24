// Session helpers shared by routes/apollo.mjs and the stage route files.

import { sendDetail, sendJson } from "./http.mjs";
import { state } from "./state.mjs";
import { FORBIDDEN_CLASSES } from "../fixtures/apollo-catalog.mjs";
import { SESSION_ERRORS } from "../fixtures/apollo-sessions.mjs";

export const FORBIDDEN = { status: 403, body: { detail: "Forbidden for this course" } };

/** Path prefix of the per-session routes; group 1 is the session id. */
export const SESSION_PATH = "^/apollo/sessions/(\\d+)";

export function sendErr(res, err) {
  return sendJson(res, err.status, err.body);
}

export function pushMessage(sess, msg) {
  sess.messages.push({ ...msg, turn_index: sess.messages.length });
}

export function studentTurns(sess) {
  return sess.messages.filter((m) => m.role === "student").length;
}

/** Resolve a session for a route, or send the backend's error. */
export async function loadSession(ctx, id) {
  const n = Number(id);
  const fixed = SESSION_ERRORS[n];
  if (fixed) {
    sendErr(ctx.res, fixed);
    return null;
  }
  const sess = state.sessions.get(n);
  if (!sess) {
    sendDetail(ctx.res, 404, "Session not found");
    return null;
  }
  if (FORBIDDEN_CLASSES.has(sess.classId)) {
    sendErr(ctx.res, FORBIDDEN);
    return null;
  }
  return sess;
}
