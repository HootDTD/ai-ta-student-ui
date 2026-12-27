#!/usr/bin/env node
// Hoot student UI mock backend. Node built-ins only; see README.md.
//
// One HTTP server serving:
//   1. every FastAPI endpoint the student UI's /api proxies call
//      (paths without the /api prefix, exactly as AI_TA_API_BASE_URL sees them),
//   2. a mock Supabase GoTrue at /auth/v1/* (point NEXT_PUBLIC_SUPABASE_URL here),
//   3. a control plane at /__mock/*.
//
//   node scripts/dev/mock/mock-backend.mjs            # 127.0.0.1:8787
//   MOCK_PORT=9999 MOCK_SPEED=0 node scripts/dev/mock/mock-backend.mjs

import { createServer } from "node:http";

import { applySetting, config, resetConfig, serverPort } from "./lib/config.mjs";
import { handleGotrue, resolveBearer } from "./lib/auth.mjs";
import { CORS_HEADERS, logLine, sendDetail, sendJson, sendText } from "./lib/http.mjs";
import { apolloError } from "./lib/apollo-errors.mjs";
import { resetState, summary } from "./lib/state.mjs";
import { sleep } from "./lib/util.mjs";
import { HOOT_ROUTES } from "./routes/hoot.mjs";
import { INPUT_ROUTES } from "./routes/inputs.mjs";
import { APOLLO_ROUTES } from "./routes/apollo.mjs";
import { PRACTICE_ROUTES } from "./routes/apollo-practice.mjs";
import { EXAM_ROUTES } from "./routes/apollo-exam.mjs";
import { materialPdf } from "./fixtures/citations.mjs";

if (process.env.NODE_ENV === "production" || process.env.RAILWAY_ENVIRONMENT) {
  console.error("mock-backend: refusing to start in a production environment.");
  process.exit(1);
}

const ROUTES = [...HOOT_ROUTES, ...INPUT_ROUTES, ...PRACTICE_ROUTES, ...EXAM_ROUTES, ...APOLLO_ROUTES];
const HOST = process.env.MOCK_HOST || "127.0.0.1";

/** One-shot forced failure from `fail=<path prefix>:<status | error_code | hang>`. */
async function consumeFailure(req, res, pathname) {
  const f = config.fail;
  if (!f || !pathname.startsWith(f.prefix)) return false;
  config.fail = null;
  logLine(`   forced failure ${f.prefix}:${f.outcome}`);
  if (f.outcome === "hang") {
    await sleep(30000);
    res.socket?.destroy();
    return true;
  }
  if (f.outcome === "drop") {
    res.socket?.destroy();
    return true;
  }
  const status = Number(f.outcome);
  if (Number.isInteger(status)) {
    sendDetail(res, status, `(mock) forced ${status} for ${pathname}`);
    return true;
  }
  const err = apolloError(f.outcome);
  sendJson(res, err.status, err.body);
  return true;
}

async function controlPlane(req, res, url) {
  const path = url.pathname.slice("/__mock".length) || "/";
  if (path === "/sample.pdf") {
    const pdf = materialPdf(url.searchParams.get("upload_id"));
    res.writeHead(200, { "Content-Type": "application/pdf", "Content-Length": pdf.length, "Accept-Ranges": "none", ...CORS_HEADERS });
    res.end(pdf);
    return;
  }
  if (path === "/reset") {
    const problems = resetConfig();
    resetState();
    sendJson(res, 200, { ok: true, config, problems });
    return;
  }
  if (path === "/set") {
    const errors = [];
    const params = new URLSearchParams(url.search);
    if (req.method === "POST") {
      let raw = "";
      for await (const chunk of req) raw += chunk;
      try {
        for (const [k, v] of Object.entries(JSON.parse(raw || "{}"))) params.set(k, Array.isArray(v) ? v.join(",") : String(v ?? ""));
      } catch {
        errors.push("body must be a JSON object");
      }
    }
    for (const [k, v] of params) {
      const e = applySetting(k, v);
      if (e) errors.push(e);
    }
    sendJson(res, errors.length ? 400 : 200, { ok: errors.length === 0, errors, config });
    return;
  }
  if (path === "/state" || path === "/") {
    sendJson(res, 200, { config, ...summary() });
    return;
  }
  sendJson(res, 404, { detail: `unknown control route ${path}` });
}

async function handle(req, res) {
  const url = new URL(req.url, `http://${req.headers.host || "127.0.0.1"}`);
  const { pathname } = url;
  logLine(`${req.method} ${pathname}${url.search}`);

  if (req.method === "OPTIONS") {
    res.writeHead(204, CORS_HEADERS);
    res.end();
    return;
  }
  if (await handleGotrue(req, res, url)) return;
  if (pathname.startsWith("/__mock")) return controlPlane(req, res, url);
  if (pathname === "/" || pathname === "/health") {
    sendJson(res, 200, { status: "ok", service: "hoot-mock-backend" });
    return;
  }

  for (const [method, re, handler, opts] of ROUTES) {
    if (method !== req.method) continue;
    const m = re.exec(pathname);
    if (!m) continue;
    let who = null;
    if (!opts?.public) {
      who = resolveBearer(req);
      if (who.error) {
        sendDetail(res, who.error.status, who.error.detail);
        return;
      }
    }
    if (await consumeFailure(req, res, pathname)) return;
    await handler({ req, res, url, who }, ...m.slice(1));
    return;
  }
  // Path known under another method -> 405, else FastAPI's 404.
  if (ROUTES.some(([, re]) => re.test(pathname))) {
    sendDetail(res, 405, "Method Not Allowed");
    return;
  }
  sendDetail(res, 404, "Not Found");
}

const problems = resetConfig();
for (const p of problems) console.error(`mock-backend: ignoring ${p}`);
resetState();

const server = createServer((req, res) => {
  handle(req, res).catch((err) => {
    console.error("mock-backend: handler crashed", err);
    if (!res.headersSent) sendText(res, 500, "Internal Server Error");
    else res.destroy();
  });
});
server.keepAliveTimeout = 65000;

const port = serverPort();
server.listen(port, HOST, () => {
  console.log(`Hoot mock backend on http://${HOST}:${port}  (GoTrue at /auth/v1, control at /__mock/state)`);
  console.log(`config: ${JSON.stringify(config)}`);
});

function shutdown() {
  server.close(() => process.exit(0));
  server.closeAllConnections?.();
  setTimeout(() => process.exit(0), 500).unref();
}
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
