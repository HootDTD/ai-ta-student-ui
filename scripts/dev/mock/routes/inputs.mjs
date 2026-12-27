// Speech, Live and stored-sketch endpoints. The work turn itself is POST /ask/stream in hoot.mjs.

import { config } from "../lib/config.mjs";
import { CORS_HEADERS, openSse, readJson, sendDetail, sendJson } from "../lib/http.mjs";
import { chatsFor } from "../lib/state.mjs";
import { randomId } from "../lib/util.mjs";
import { liveReaction } from "../fixtures/inputs.mjs";
import { isEnrolled } from "./hoot.mjs";

const TOKEN_TTL_S = 60;

function speechStatus({ res }) {
  sendJson(res, 200, { available: config.speech !== "off" });
}

async function speechToken({ req, res, who }) {
  const body = await readJson(req);
  if (body.notice !== "voice-2") return sendDetail(res, 403, "notice_required");
  if (!isEnrolled(who.persona, body.search_space_id)) return sendDetail(res, 403, "Forbidden for this course");
  if (config.speech === "429") return sendDetail(res, 429, "rate_limited");
  if (config.speech !== "on") return sendDetail(res, 503, "speech_unavailable");
  const token = { token: `ek_mock_${randomId()}`, expires_at: Math.floor(Date.now() / 1000) + TOKEN_TTL_S };
  return sendJson(res, 200, token, { "Cache-Control": "no-store" });
}

async function liveObserve({ req, res, who }) {
  const body = await readJson(req);
  if (!isEnrolled(who.persona, body.search_space_id)) return sendDetail(res, 403, "Forbidden for this course");
  const sse = openSse(req, res);
  await sse.wait(900);
  const reaction = liveReaction(body);
  if (reaction) sse.frame("reaction", reaction);
  else sse.frame("quiet", { seq: body.seq });
  return sse.end();
}

function turnSketch({ res, who }, chatId, turnId) {
  const png = chatsFor(who.persona).get(chatId)?.sketches.get(turnId);
  if (!png) return sendDetail(res, 404, "sketch not found");
  res.writeHead(200, { "Content-Type": "image/png", "Content-Length": png.length, ...CORS_HEADERS });
  return res.end(png);
}

export const INPUT_ROUTES = [
  ["GET", /^\/speech\/status$/, speechStatus],
  ["POST", /^\/speech\/token$/, speechToken],
  ["POST", /^\/live\/observe$/, liveObserve],
  ["GET", /^\/chats\/([^/]+)\/turns\/([^/]+)\/sketch$/, turnSketch],
];
