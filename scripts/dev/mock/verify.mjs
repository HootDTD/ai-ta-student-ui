#!/usr/bin/env node
// End-to-end check of the mock backend, directly and through the Next app.
//
//   node scripts/dev/mock/verify.mjs --mock http://127.0.0.1:8787               # mock only
//   ... --next http://127.0.0.1:3001                                            # + pages and /api proxies
//   ... --scenarios                                                             # + magic words (~1.5 min)
//
// --mock is required: the run resets that mock, which may be one somebody else is using.
// Uses fetch only. Exits non-zero on the first summary with failures.

import { verifyExam } from "./verify/apollo-exam.mjs";
import { verifyPractice } from "./verify/apollo-practice.mjs";
import { verifyStages } from "./verify/apollo-stages.mjs";
import { verifyInputs } from "./verify/inputs.mjs";

const args = process.argv.slice(2);
const arg = (name, fallback) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : fallback;
};
const MOCK = arg("--mock", null);
const NEXT = arg("--next", null);
if (!/^https?:\/\//.test(MOCK ?? "")) {
  console.error("Give the mock to check with --mock <http address>. The check resets it.");
  process.exit(2);
}

let failures = 0;
const ok = (cond, label, extra = "") => {
  if (!cond) failures += 1;
  console.log(`${cond ? "PASS" : "FAIL"}  ${label}${extra ? `  ${extra}` : ""}`);
};

async function json(url, init = {}) {
  const res = await fetch(url, init);
  const text = await res.text();
  let body = null;
  try {
    body = JSON.parse(text);
  } catch {
    body = text;
  }
  return { status: res.status, headers: res.headers, body };
}

/** Read an SSE response, recording arrival time of each frame. */
async function sse(url, init) {
  const t0 = Date.now();
  const res = await fetch(url, init);
  const frames = [];
  if (!res.ok || !res.body) return { status: res.status, frames, body: await res.text() };
  const reader = res.body.getReader();
  const dec = new TextDecoder();
  let buf = "";
  let dropped = false;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      buf += dec.decode(value, { stream: true });
      const parts = buf.split("\n\n");
      buf = parts.pop() ?? "";
      for (const p of parts) {
        const ev = /^event: (.*)$/m.exec(p)?.[1];
        const data = /^data: (.*)$/m.exec(p)?.[1];
        if (ev && data) frames.push({ event: ev, data: JSON.parse(data), t: Date.now() - t0 });
      }
    }
  } catch {
    dropped = true;
  }
  return { status: res.status, frames, dropped, contentType: res.headers.get("content-type") };
}

const seq = (r) => r.frames.map((f) => (f.event === "working" || f.event === "status" ? `${f.event}:${f.data.stage}` : f.event));

async function signIn(base, email = "maya@hoot.test") {
  const r = await json(`${base}/auth/v1/token?grant_type=password`, {
    method: "POST",
    headers: { apikey: "mock-anon-key", "Content-Type": "application/json" },
    body: JSON.stringify({ email, password: "anything" }),
  });
  return r.body.access_token;
}

async function checkGotrue() {
  console.log(`\n== GoTrue at ${MOCK}`);
  const pre = await fetch(`${MOCK}/auth/v1/token?grant_type=password`, {
    method: "OPTIONS",
    headers: {
      Origin: "http://localhost:3001",
      "Access-Control-Request-Method": "POST",
      "Access-Control-Request-Headers": "apikey,content-type,authorization",
    },
  });
  const allow = (pre.headers.get("access-control-allow-headers") || "").toLowerCase();
  ok(pre.status === 204 && allow.includes("apikey") && allow.includes("authorization"), "CORS preflight", `${pre.status} ${allow}`);
  const si = await json(`${MOCK}/auth/v1/token?grant_type=password`, {
    method: "POST",
    headers: { apikey: "k", "Content-Type": "application/json" },
    body: JSON.stringify({ email: "maya@hoot.test", password: "pw" }),
  });
  ok(si.status === 200 && si.body.access_token?.startsWith("mock.maya.") && si.body.expires_at && si.headers.get("access-control-allow-origin") === "*", "sign in");
  const bad = await json(`${MOCK}/auth/v1/token?grant_type=password`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: "maya@hoot.test", password: "wrong" }),
  });
  ok(bad.status === 400 && bad.body.error_description === "Invalid login credentials", "wrong password");
  const su = await json(`${MOCK}/auth/v1/signup`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: "new@hoot.test", password: "secret1" }),
  });
  ok(su.status === 200 && su.body.access_token, "sign up (auto-confirm)");
  const sc = await json(`${MOCK}/auth/v1/signup`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: "confirm@hoot.test", password: "secret1" }),
  });
  ok(sc.status === 200 && !sc.body.access_token && sc.body.email, "sign up (confirmation required)");
  const rf = await json(`${MOCK}/auth/v1/token?grant_type=refresh_token`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ refresh_token: si.body.refresh_token }),
  });
  ok(rf.status === 200 && rf.body.access_token && rf.body.user.email === "maya@hoot.test", "refresh token");
  const u = await json(`${MOCK}/auth/v1/user`, { headers: { Authorization: `Bearer ${si.body.access_token}` } });
  ok(u.status === 200 && u.body.email === "maya@hoot.test", "GET /auth/v1/user");
}

/** `api` = base for backend calls: mock root, or `${NEXT}/api`. */
async function checkEndpoints(api, label, token) {
  console.log(`\n== Endpoints via ${label}`);
  const H = { Authorization: `Bearer ${token}` };
  const HJ = { ...H, "Content-Type": "application/json" };
  const get = (p) => json(`${api}${p}`, { headers: H });
  const post = (p, body) => json(`${api}${p}`, { method: "POST", headers: HJ, body: JSON.stringify(body ?? {}) });

  const mc = await get("/my-classes");
  ok(mc.status === 200 && mc.body.length >= 5, "my-classes", `${mc.body.length} classes`);
  ok((await get("/classes")).status === 200, "classes");
  const chats = await get("/chats?search_space_id=101");
  ok(chats.status === 200 && chats.body.length >= 15, "chats list", `${chats.body.length} chats`);
  ok((await get("/chats/chat-two-turn")).body.turns?.length === 2, "chat get");
  ok((await get("/chats/chat-missing")).status === 404, "chat get 404");
  ok((await json(`${api}/chats/chat-nodelete`, { method: "DELETE", headers: H })).status === 500, "chat delete 500");
  ok((await json(`${api}/chats/chat-code`, { method: "DELETE", headers: H })).status === 204, "chat delete 204");
  ok((await json(`${api}/invite-links/resolve/GOOD101`)).body.course_name === "Calculus II", "invite resolve");
  ok((await json(`${api}/invite-links/resolve/EXPIRED`)).status === 404, "invite resolve 404");
  ok((await post("/invite-links/redeem/FLUIDS")).body.success === true, "invite redeem");
  ok((await get("/materials/file-url?upload_id=501")).body.url?.includes("sample.pdf"), "materials file-url");
  ok((await get("/materials/file-url?upload_id=599")).status === 404, "materials file-url 404");
  ok((await get("/reports/ai-use/r-good")).body.markdown?.includes("#turn-"), "ai-use report");
  ok((await get("/reports/ai-use/r-404")).status === 404, "ai-use report 404");
  const pdfPath = label.startsWith("next") ? "/reports/ai-use/r-good/pdf" : "/reports/ai-use/r-good.pdf";
  const pdf = await fetch(`${api}${pdfPath}`, { headers: H });
  ok(pdf.status === 200 && (await pdf.text()).startsWith("%PDF"), "ai-use report pdf");

  const concepts = await get("/apollo/concepts?search_space_id=101");
  ok(concepts.status === 200 && concepts.body.concepts.length === 12, "apollo concepts", `${concepts.body.concepts?.length}`);
  ok((await get("/apollo/concepts?search_space_id=105")).body.concepts?.length === 0, "apollo concepts empty (105)");
  ok((await get("/apollo/concepts?search_space_id=199")).status === 403, "apollo concepts 403 (199)");
  const probs = await get("/apollo/problems?search_space_id=101&concept_id=14");
  const bands = new Set(probs.body.problems?.map((p) => p.grade?.band).filter(Boolean));
  ok(probs.status === 200 && bands.size === 3 && probs.body.problems.some((p) => /\$/.test(p.problem_text)), "apollo problems (3 bands, LaTeX + ASCII)");
  ok((await get("/apollo/problems?search_space_id=102&concept_id=31&difficulty=hard")).body.problems?.length === 0, "apollo problems empty difficulty");
  const prog = await get("/apollo/progress?search_space_id=101");
  ok(prog.status === 200 && prog.body.level === 3 && prog.body.detail.mastery.length === 10, "apollo progress", `level ${prog.body.level}`);

  const start = await post("/apollo/sessions", { search_space_id: 101, concept_id: 14, difficulty: "intro", problem_id: "ibp_x_e_x" });
  ok(start.status === 200 && start.body.session_id, "apollo start session", `#${start.body.session_id}`);
  const sid = start.body.session_id;
  const snap = await get(`/apollo/sessions/${sid}`);
  ok(snap.status === 200 && snap.body.problem?.id === "ibp_x_e_x", "apollo session snapshot");
  ok((await get("/apollo/sessions/9404")).status === 404, "apollo session 404");
  ok((await post(`/apollo/sessions/${sid}/done`)).body.error_code === "empty_attempt", "done with no turns -> empty_attempt");

  // Streaming turn through this base.
  const t = await sse(`${api}/apollo/sessions/${sid}/chat/stream`, {
    method: "POST",
    headers: HJ,
    body: JSON.stringify({ message: "Let u = x and dv = e^x dx /fast /cover" }),
  });
  const ts = seq(t);
  ok(
    JSON.stringify(ts) === JSON.stringify(["received", "working:accepted", "working:reading", "working:thinking", "reply", "complete"]),
    "apollo /chat/stream sequence",
    ts.join(" > "),
  );
  const spread = t.frames.length ? t.frames[t.frames.length - 1].t - t.frames[0].t : 0;
  ok(spread >= 700, "apollo /chat/stream unbuffered (frames spread over time)", t.frames.map((f) => `${f.event}@${f.t}ms`).join(" "));
  ok(t.frames.at(-1)?.data.payload?.covered_topics?.length >= 1, "covered_topics on /cover");

  const auto = await sse(`${api}/apollo/sessions/${sid}/chat/stream`, {
    method: "POST",
    headers: HJ,
    body: JSON.stringify({ message: "that's everything /fast /done /grade fast /band advanced" }),
  });
  const as = seq(auto);
  ok(as.join(",") === "received,working:accepted,working:reading,working:thinking,reply,working:grading,complete" && auto.frames.at(-1).data.payload.intent_executed?.result?.rubric?.overall?.band === "advanced", "auto-done lane", as.join(" > "));

  const err = await sse(`${api}/apollo/sessions/9001/chat/stream`, {
    method: "POST",
    headers: HJ,
    body: JSON.stringify({ message: "hmm /fast /err frozen" }),
  });
  ok(err.frames.at(-1)?.event === "error" && err.frames.at(-1).data.body.error_code === "session_frozen", "in-stream error frame", seq(err).join(" > "));

  const drop = await sse(`${api}/apollo/sessions/9001/chat/stream`, {
    method: "POST",
    headers: HJ,
    body: JSON.stringify({ message: "x /fast /drop-after-reply" }),
  });
  const last = drop.frames.at(-1)?.event;
  ok(last === "reply", "dropped stream ends without terminal event", `${seq(drop).join(" > ")} dropped=${drop.dropped}`);

  const aside = await sse(`${api}/apollo/sessions/9001/chat/stream`, {
    method: "POST",
    headers: HJ,
    body: JSON.stringify({ message: "what is the parts formula? /fast", ask_hoot: true }),
  });
  ok(seq(aside).join(",") === "received,working:accepted,reply,complete" && aside.frames[1].data.message === "Got it — Hoot is looking it up…", "ask hoot aside lane", seq(aside).join(" > "));

  const frozen = await sse(`${api}/apollo/sessions/9004/chat/stream`, {
    method: "POST",
    headers: HJ,
    body: JSON.stringify({ message: "hello" }),
  });
  ok(seq(frozen).join(",") === "received,working:accepted,error" && frozen.frames.at(-1).data.body.error_code === "session_frozen", "ended session -> in-stream session_frozen", seq(frozen).join(" > "));

  const pre = await json(`${api}/apollo/sessions/9001/chat/stream`, {
    method: "POST",
    headers: HJ,
    body: JSON.stringify({ message: "x /err-pre parser" }),
  });
  ok(pre.status === 422 && pre.body.error_code === "parser_could_not_extract", "pre-stream HTTP error (/err-pre)");

  const pend = await sse(`${api}/apollo/sessions/9001/chat/stream`, {
    method: "POST",
    headers: HJ,
    body: JSON.stringify({ message: "I think that's it /pending done" }),
  });
  ok(seq(pend).join(",") === "received,working:accepted,reply,complete" && pend.frames.at(-1).data.payload.intent_pending?.intent === "done", "intent confirmation lane", seq(pend).join(" > "));
  const affirm = await sse(`${api}/apollo/sessions/9001/chat/stream`, {
    method: "POST",
    headers: HJ,
    body: JSON.stringify({ message: "yes /grade fast /band intermediate" }),
  });
  ok(seq(affirm).join(",") === "received,working:accepted,reply,complete" && affirm.frames.at(-1).data.payload.intent_executed?.result?.rubric?.overall?.band === "intermediate", "affirmed done lane (no grading frame)", seq(affirm).join(" > "));

  const blocking = await post("/apollo/sessions/9001/chat", { message: "blocking turn /fast" });
  ok(blocking.status === 200 && typeof blocking.body.apollo_reply === "string", "blocking /chat");

  const d0 = Date.now();
  const doneR = await post("/apollo/sessions/9013/done");
  ok(doneR.status === 200 && doneR.body.rubric.overall.band === "beginner" && doneR.body.topics?.length, "done (9013 beginner)", `${Date.now() - d0} ms`);

  const kg = (await get("/apollo/sessions/9002")).body.kg;
  const types = new Set(kg.nodes.map((n) => n.node_type));
  ok(types.size === 6 && kg.nodes.some((n) => n.content.latex) && kg.nodes.some((n) => n.node_type === "equation" && !n.content.latex), "KG: six node types, latex on and off", [...types].join(","));
  ok((await post(`/apollo/sessions/${sid}/retry`)).body.ok === true, "retry");
  ok((await post(`/apollo/sessions/${sid}/restart_problem`)).body.ok === true, "restart_problem");
  const nx = await post(`/apollo/sessions/${sid}/next`, { difficulty: "standard" });
  ok(nx.status === 200 && nx.body.problem?.difficulty === "standard", "next problem");
  ok((await post(`/apollo/sessions/${sid}/end`)).body.ok === true, "end session");

  // Hoot SSE.
  const h = await sse(`${api}/ask/stream`, {
    method: "POST",
    headers: HJ,
    body: JSON.stringify({ chat_id: `verify-${Date.now()}`, search_space_id: 101, question: "What is an improper integral? /short", attachments: [] }),
  });
  const hs = [...new Set(seq(h))];
  ok(
    hs.join(",") === "status:retrieving,status:analyzing,reasoning,token,status:formatting,answer",
    "hoot /ask/stream sequence",
    hs.join(" > "),
  );
  const tokens = h.frames.filter((f) => f.event === "token");
  ok(tokens.length > 5 && tokens.at(-1).t - tokens[0].t > 200, "hoot tokens arrive incrementally", `${tokens.length} tokens over ${tokens.at(-1)?.t - tokens[0]?.t} ms`);
  const ans = h.frames.find((f) => f.event === "answer");
  ok(Array.isArray(ans?.data.citations) && ans.data.answer.includes("## Answer"), "hoot answer + citations");
  const herr = await sse(`${api}/ask/stream`, {
    method: "POST",
    headers: HJ,
    body: JSON.stringify({ chat_id: `verify-e-${Date.now()}`, search_space_id: 101, question: "what is a series /short /err", attachments: [] }),
  });
  ok(herr.frames.at(-1)?.event === "error" && herr.frames.at(-1).data.message.startsWith("[error]"), "hoot mid-stream error");
  const h403 = await json(`${api}/ask/stream`, {
    method: "POST",
    headers: HJ,
    body: JSON.stringify({ chat_id: "x", search_space_id: 199, question: "hi", attachments: [] }),
  });
  ok(h403.status === 403, "hoot pre-stream 403", JSON.stringify(h403.body));
  return sid;
}

async function checkPages() {
  console.log(`\n== Pages via ${NEXT}`);
  for (const p of ["/", "/apollo", "/apollo?class=101", "/apollo?session=9002&class=101", "/apollo/progress", "/apollo/progress?class=101", "/join/GOOD101", "/report/r-good"]) {
    const res = await fetch(`${NEXT}${p}`);
    const html = await res.text();
    ok(res.status === 200 && html.includes("<html"), `page ${p}`, `${res.status} ${html.length} bytes`);
  }
}

/** Magic words, Done bands, grading delays, every error code, empty states. */
async function checkScenarios(base, label, token) {
  console.log(`\n== Scenario switches via ${label}`);
  const api = base;
  const HJ = { Authorization: `Bearer ${token}`, "Content-Type": "application/json" };
  const turn = (sid, message, extra = {}) =>
    sse(`${api}/apollo/sessions/${sid}/chat/stream`, { method: "POST", headers: HJ, body: JSON.stringify({ message, ...extra }) });
  const newSession = async (problem_id = "ibp_x_e_x") =>
    (await json(`${api}/apollo/sessions`, { method: "POST", headers: HJ, body: JSON.stringify({ search_space_id: 101, concept_id: 14, difficulty: "intro", problem_id }) })).body.session_id;
  const doneOn = async (sid) => {
    const t0 = Date.now();
    const r = await json(`${api}/apollo/sessions/${sid}/done`, { method: "POST", headers: HJ });
    return { ...r, ms: Date.now() - t0 };
  };

  // Each band on Done, chosen by a magic word in an earlier turn.
  for (const band of ["advanced", "intermediate", "beginner"]) {
    const sid = await newSession();
    await turn(sid, `u is x /fast /band ${band} /grade fast`);
    const d = await doneOn(sid);
    const statuses = [...new Set((d.body.topics ?? []).map((t) => t.status))].sort().join(",");
    ok(d.status === 200 && d.body.rubric?.overall?.band === band && d.ms < 600, `/band ${band} + /grade fast`, `${d.ms} ms, topics ${statuses}`);
  }

  // Slow grading.
  {
    const sid = await newSession();
    await turn(sid, "u is x /fast /grade slow");
    const d = await doneOn(sid);
    ok(d.status === 200 && d.ms >= 19500, "/grade slow (20 s Done)", `${d.ms} ms`);
  }

  // Slow turn.
  {
    const sid = await newSession();
    const t = await turn(sid, "u is x /slow");
    const last = t.frames.at(-1);
    ok(last?.event === "complete" && last.t >= 20000, "/slow turn", t.frames.map((f) => `${f.event}@${f.t}`).join(" "));
  }

  // Coverage celebration.
  {
    const sid = await newSession();
    const t = await turn(sid, "everything at once /fast /cover-all");
    const p = t.frames.at(-1)?.data.payload;
    ok(p?.covered_topics?.length >= 3 && p.open_graded_topics === 0, "/cover-all celebration", `${p?.covered_topics?.length} topics, open ${p?.open_graded_topics}`);
  }

  // Every Apollo error code, in-stream.
  const { ERROR_CODES, apolloError } = await import("./lib/apollo-errors.mjs");
  for (const code of ERROR_CODES) {
    const t = await turn(9001, `oops /fast /err ${code}`);
    const last = t.frames.at(-1);
    const want = apolloError(code).status;
    ok(last?.event === "error" && last.data.body.error_code === code && last.data.status === want && last.data.message, `/err ${code}`, `${want}`);
  }

  // Hoot stream error mid-answer and the refusal.
  {
    const h = await sse(`${api}/ask/stream`, { method: "POST", headers: HJ, body: JSON.stringify({ chat_id: `s-${Date.now()}`, search_space_id: 101, question: "derive it /long /err", attachments: [] }) });
    ok(h.frames.some((f) => f.event === "token") && h.frames.at(-1)?.event === "error", "hoot /err mid-answer (after tokens)");
    const r = await sse(`${api}/ask/stream`, { method: "POST", headers: HJ, body: JSON.stringify({ chat_id: `s2-${Date.now()}`, search_space_id: 101, question: "tell me /notfound", attachments: [] }) });
    ok(r.frames.find((f) => f.event === "answer")?.data.answer === "Not found in the approved materials.", "hoot /notfound refusal");
  }

  // Empty states via the control plane (same switch as MOCK_EMPTY).
  await fetch(`${MOCK}/__mock/set?empty=classes,chats,problems`);
  ok(JSON.stringify((await json(`${api}/my-classes`, { headers: HJ })).body) === "[]", "empty=classes");
  ok(JSON.stringify((await json(`${api}/chats?search_space_id=101`, { headers: HJ })).body) === "[]", "empty=chats");
  ok((await json(`${api}/apollo/problems?search_space_id=101&concept_id=14`, { headers: HJ })).body.problems?.length === 0, "empty=problems");
  await fetch(`${MOCK}/__mock/set?empty=none`);
  ok((await json(`${api}/my-classes`, { headers: HJ })).body.length > 0, "empty=none restores");
}

// Start from seeded state so repeated runs are independent.
await fetch(`${MOCK}/__mock/reset`, { method: "POST" });
await checkGotrue();
const token = await signIn(MOCK);
await checkEndpoints(MOCK, "mock (direct)", token);
if (NEXT) {
  await fetch(`${MOCK}/__mock/reset`, { method: "POST" });
  await checkPages();
  await checkEndpoints(`${NEXT}/api`, "next /api proxies", token);
}
if (args.includes("--scenarios")) {
  await fetch(`${MOCK}/__mock/reset`, { method: "POST" });
  await checkScenarios(NEXT ? `${NEXT}/api` : MOCK, NEXT ? "next /api proxies" : "mock (direct)", token);
}
await fetch(`${MOCK}/__mock/reset`, { method: "POST" });
for (const check of [verifyStages, verifyPractice, verifyExam, verifyInputs]) {
  await check({ mock: MOCK, api: NEXT ? `${NEXT}/api` : MOCK, token, ok, json, sse });
}
console.log(`\n${failures === 0 ? "ALL PASSED" : `${failures} FAILED`}`);
process.exit(failures === 0 ? 0 : 1);
