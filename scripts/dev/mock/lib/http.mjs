// HTTP and SSE helpers for the mock backend. Node built-ins only.

import { config, scaled } from "./config.mjs";
import { sleep } from "./util.mjs";

/** Permissive CORS: the browser calls the mock GoTrue cross-origin. */
export const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "apikey, authorization, content-type, x-client-info, x-supabase-api-version, accept-profile, content-profile, prefer",
  "Access-Control-Allow-Methods": "GET, POST, PUT, PATCH, DELETE, OPTIONS",
  "Access-Control-Max-Age": "600",
};

export function sendJson(res, status, body, extraHeaders = {}) {
  if (res.headersSent || res.destroyed) return;
  const text = JSON.stringify(body);
  res.writeHead(status, {
    "Content-Type": "application/json",
    "Content-Length": Buffer.byteLength(text),
    ...CORS_HEADERS,
    ...extraHeaders,
  });
  res.end(text);
}

export function sendText(res, status, text, contentType = "text/plain; charset=utf-8") {
  if (res.headersSent || res.destroyed) return;
  res.writeHead(status, { "Content-Type": contentType, ...CORS_HEADERS });
  res.end(text);
}

export function sendEmpty(res, status = 204) {
  if (res.headersSent || res.destroyed) return;
  res.writeHead(status, CORS_HEADERS);
  res.end();
}

/** FastAPI HTTPException body. */
export function sendDetail(res, status, detail) {
  sendJson(res, status, { detail });
}

/** Apollo named error body (`apollo/api.py::_err_payload`). */
export function sendApolloError(res, err) {
  sendJson(res, err.status, err.body);
}

export async function readBody(req) {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  return Buffer.concat(chunks).toString("utf8");
}

export async function readJson(req) {
  const text = await readBody(req);
  if (!text.trim()) return {};
  try {
    const parsed = JSON.parse(text);
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

/**
 * Open a Server-Sent-Events response with the backend's headers
 * (`apollo/handlers/chat_stream.py::STREAM_HEADERS`) and return a writer.
 *
 * Each frame is written in one `res.write` with its trailing blank line, and
 * the socket has Nagle disabled, so frames leave the process as they happen.
 * `alive()` turns false once the client hangs up; every helper then no-ops.
 */
export function openSse(req, res) {
  res.writeHead(200, {
    "Content-Type": "text/event-stream; charset=utf-8",
    "Cache-Control": "no-cache",
    "X-Accel-Buffering": "no",
    Connection: "keep-alive",
    ...CORS_HEADERS,
  });
  res.socket?.setNoDelay(true);
  if (typeof res.flushHeaders === "function") res.flushHeaders();
  let closed = false;
  res.on("close", () => {
    closed = true;
  });
  const alive = () => !closed && !res.destroyed && !res.writableEnded;
  return {
    alive,
    /** `event: <name>\ndata: <json>\n\n` (server.py::_sse_event). */
    frame(event, data) {
      if (!alive()) return false;
      res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
      return true;
    },
    /** Realistic pause scaled by MOCK_SPEED; resolves early if the client left. */
    async wait(ms) {
      if (!alive()) return;
      await sleep(scaled(ms));
    },
    end() {
      if (alive()) res.end();
    },
    /** Kill the TCP connection with no terminal event (a dropped stream). */
    drop() {
      if (alive()) res.socket?.destroy();
    },
  };
}

/** Scaled sleep for ordinary (non-SSE) handlers. */
export function delay(ms) {
  return sleep(scaled(ms));
}

export function logLine(text) {
  if (config.log) process.stdout.write(`${new Date().toISOString().slice(11, 23)} ${text}\n`);
}
