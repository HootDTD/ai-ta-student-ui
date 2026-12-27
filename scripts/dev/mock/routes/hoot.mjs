// Hoot, enrolment, materials and AI-use report endpoints.

import { config, isEmptyForced, parseMagic } from "../lib/config.mjs";
import { delay, openSse, readJson, sendDetail, sendEmpty, sendJson } from "../lib/http.mjs";
import { chatsFor, student } from "../lib/state.mjs";
import { chunkText, clip, sleep } from "../lib/util.mjs";
import { CLASSES, CLASS_BY_ID, INVITES, PERSONAS } from "../fixtures/classes.mjs";
import {
  HOOT_ANSWERS,
  REASONING_DELTAS,
  ROTATION_BY_CLASS,
  finalAnswerText,
} from "../fixtures/hoot-answers.mjs";
import { CHAT_MODEL } from "../fixtures/chats.mjs";
import { WORK_ERRORS, readingOf, storedWork } from "../fixtures/inputs.mjs";
import { AI_USE_REPORTS, samplePdf } from "../fixtures/ai-use-reports.mjs";

function enrolledClassIds(persona) {
  const base = PERSONAS[persona]?.classes ?? [];
  const extra = [...(student(persona).enrolled ?? [])];
  return [...new Set([...base, ...extra])];
}

export function isEnrolled(persona, classId) {
  return enrolledClassIds(persona).includes(Number(classId));
}

// ---------------------------------------------------------------------------

async function myClasses(ctx) {
  const { res, who } = ctx;
  const persona = PERSONAS[who.persona] ?? {};
  if (persona.classesHangMs) await sleep(persona.classesHangMs);
  if (persona.classesError) {
    return sendDetail(res, 500, "Failed to load enrolled classes: (mock) connection to database refused");
  }
  if (isEmptyForced("classes")) return sendJson(res, 200, []);
  const rows = enrolledClassIds(who.persona)
    .map((id) => CLASS_BY_ID.get(id))
    .filter(Boolean)
    .map(({ id, slug, name, subject_name }) => ({ id, slug, name, subject_name }));
  return sendJson(res, 200, rows);
}

function listChats(ctx) {
  const { res, who, url } = ctx;
  const ssid = Number(url.searchParams.get("search_space_id"));
  if (isEmptyForced("chats")) return sendJson(res, 200, []);
  const rows = [...chatsFor(who.persona).values()]
    .filter((c) => !ssid || c.search_space_id === ssid)
    .sort((a, b) => (a.updated_at < b.updated_at ? 1 : -1))
    .map((c) => ({
      chat_id: c.chat_id,
      search_space_id: c.search_space_id,
      title: clip(c.turns.find((t) => t.role === "user")?.content ?? "", 120) || null,
      turn_count: c.zeroTurns ? 0 : c.turns.length,
      created_at: c.created_at,
      updated_at: c.updated_at,
    }));
  return sendJson(res, 200, rows);
}

function getChat(ctx, chatId) {
  const chat = chatsFor(ctx.who.persona).get(chatId);
  if (!chat || chat.missing) return sendDetail(ctx.res, 404, "chat not found");
  return sendJson(ctx.res, 200, {
    chat_id: chat.chat_id,
    meta: chat.meta,
    memory_summary: chat.memory_summary,
    turns: chat.turns,
  });
}

function deleteChat(ctx, chatId) {
  const chats = chatsFor(ctx.who.persona);
  const chat = chats.get(chatId);
  if (chat?.noDelete) return sendDetail(ctx.res, 500, "failed to delete chat");
  chats.delete(chatId);
  return sendEmpty(ctx.res, 204);
}

function ensureChat(persona, chatId, classId) {
  const chats = chatsFor(persona);
  let chat = chats.get(chatId);
  if (!chat) {
    const now = new Date().toISOString();
    const cls = CLASS_BY_ID.get(classId);
    chat = {
      chat_id: chatId,
      search_space_id: classId,
      created_at: now,
      updated_at: now,
      meta: { search_space_id: classId, class_name: cls?.name ?? "", subject_name: cls?.subject_name ?? "" },
      memory_summary: "",
      turns: [],
      sketches: new Map(),
      zeroTurns: false,
      missing: false,
      noDelete: false,
    };
    chats.set(chatId, chat);
  }
  return chat;
}

function appendTurn(chat, role, content, extra = {}) {
  const now = new Date().toISOString();
  chat.turns.push({
    turn_id: `${chat.chat_id}-t${chat.turns.length}`,
    role,
    content,
    created_at: now,
    model: role === "assistant" ? CHAT_MODEL : null,
    tool_name: null,
    tool_inputs: null,
    attachments: [],
    citations: [],
    ...extra,
  });
  chat.updated_at = now;
}

async function createChat(ctx, chatId) {
  const body = await readJson(ctx.req);
  const chat = ensureChat(ctx.who.persona, chatId, Number(body.search_space_id) || 101);
  return sendJson(ctx.res, 200, { chat_id: chat.chat_id, search_space_id: chat.search_space_id });
}

// ---------------------------------------------------------------------------
// /ask/stream
// ---------------------------------------------------------------------------

const ANSWER_WORDS = Object.keys(HOOT_ANSWERS);

function pickAnswer(words, question, classId, chat) {
  for (const key of ANSWER_WORDS) if (words.has(key)) return HOOT_ANSWERS[key];
  if (config.hoot && HOOT_ANSWERS[config.hoot]) return HOOT_ANSWERS[config.hoot];
  const q = ` ${question.toLowerCase()} `;
  for (const key of ANSWER_WORDS) {
    if (HOOT_ANSWERS[key].keywords.some((k) => q.includes(k))) return HOOT_ANSWERS[key];
  }
  const rotation = ROTATION_BY_CLASS[classId] ?? ROTATION_BY_CLASS.default;
  const asked = chat ? chat.turns.filter((t) => t.role === "user").length : 0;
  return HOOT_ANSWERS[rotation[asked % rotation.length]];
}

/** Validate like server.py before the stream opens. Returns true if handled. */
function preStreamError(ctx, body, words) {
  const { res, who } = ctx;
  if (words.has("http")) {
    const status = Number(words.get("http")) || 500;
    const detail =
      status === 403 ? "Forbidden for this course" : status === 404 ? "Unknown search_space_id" : "(mock) forced HTTP error";
    sendDetail(res, status, detail);
    return true;
  }
  const question = String(body.question ?? "").trim();
  const attachments = Array.isArray(body.attachments) ? body.attachments : [];
  if (!question && attachments.length === 0 && !body.work) {
    sendDetail(res, 400, "Provide a question or image attachments");
    return true;
  }
  const classId = Number(body.search_space_id);
  if (!CLASS_BY_ID.has(classId)) {
    sendDetail(res, 404, "Unknown search_space_id");
    return true;
  }
  if (!isEnrolled(who.persona, classId) || classId === 199) {
    sendDetail(res, 403, "Forbidden for this course");
    return true;
  }
  return false;
}

/**
 * The part of a `work` turn before retrieval. Nothing is stored unless the work could be read. Returns the chat, or
 * null when the turn ended here.
 */
async function readWorkTurn({ who, body, words, sse, w, chatId, classId }) {
  sse.frame("status", { stage: "understanding", message: "Reading your work..." });
  await w(1400);
  if (words.has("unreadable")) {
    sse.frame("error", { code: "sketch_unreadable", message: WORK_ERRORS.sketch_unreadable });
    sse.end();
    return null;
  }
  const reading = readingOf(body.work);
  const saved = !words.has("unsaved");
  const chat = ensureChat(who.persona, chatId, classId);
  const { work, sketchPng } = storedWork(body.work, reading);
  appendUserTurn(chat, body, "[sketched question]", saved ? { work } : {});
  if (saved && sketchPng) chat.sketches.set(chat.turns.at(-1).turn_id, sketchPng);
  if (words.has("dropped")) {
    await sleep(50); // even at speed 0, let the frame above arrive before the cut
    sse.drop();
    return null;
  }
  if (!words.has("noreading")) sse.frame("interpretation", { ...reading, saved });
  return chat;
}

function appendUserTurn(chat, body, placeholder, extra = {}) {
  const attachments = Array.isArray(body.attachments) ? body.attachments : [];
  appendTurn(chat, "user", String(body.question ?? "").trim() || placeholder, {
    attachments: attachments.map((a) => ({ name: String(a.name ?? "image"), mime: String(a.mime ?? "image/png") })),
    ...extra,
  });
}

async function askStream(ctx) {
  const { req, res, who } = ctx;
  const body = await readJson(req);
  const { words, text } = parseMagic(body.question);
  if (preStreamError(ctx, body, words)) return;

  const classId = Number(body.search_space_id);
  const chatId = String(body.chat_id || `chat-${Date.now()}`);
  const attachments = Array.isArray(body.attachments) ? body.attachments : [];
  const answer = pickAnswer(words, text, classId, chatsFor(who.persona).get(chatId));

  const slow = words.has("slow") ? 3 : 1;
  const sse = openSse(req, res);
  const w = (ms) => sse.wait(ms * slow);

  let chat;
  if (body.work) {
    chat = await readWorkTurn({ who, body, words, sse, w, chatId, classId });
    if (!chat) return;
  } else {
    chat = ensureChat(who.persona, chatId, classId);
    appendUserTurn(chat, body, "[image-only question]");
    if (attachments.length) {
      sse.frame("status", { stage: "vision", message: "Reading image attachments..." });
      await w(1400);
    }
  }
  sse.frame("status", { stage: "retrieving", message: "Searching course materials..." });
  await w(1500);
  const n = answer.refusal ? 0 : Math.max(1, answer.citations.length + 3);
  sse.frame("status", {
    stage: "analyzing",
    message: `Analyzing ${n} relevant excerpt${n !== 1 ? "s" : ""}...`,
  });
  for (const delta of REASONING_DELTAS) {
    await w(500);
    sse.frame("reasoning", { text: delta });
  }
  await w(500);

  const full = finalAnswerText(answer);
  // The token stream carries the prose only; the Results / Citations tail is
  // added by format_answer and arrives in the `answer` event.
  const chunks = chunkText(answer.body);
  const failAt = words.has("err") || words.has("drop") ? Math.floor(chunks.length / 2) : -1;
  for (let i = 0; i < chunks.length; i += 1) {
    if (!sse.alive()) return;
    if (i === failAt) {
      if (words.has("drop")) {
        sse.drop();
        return;
      }
      const failure = body.work
        ? { code: "pipeline_failed", message: WORK_ERRORS.pipeline_failed }
        : { message: "[error] (mock) upstream model connection reset while streaming" };
      sse.frame("error", failure);
      appendTurn(chat, "assistant", failure.message);
      sse.end();
      return;
    }
    sse.frame("token", { text: chunks[i] });
    await w(40);
  }
  sse.frame("status", { stage: "formatting", message: "Preparing answer..." });
  await w(300);
  sse.frame("answer", { answer: full, citations: answer.citations, logs: [] });
  appendTurn(chat, "assistant", full, { citations: answer.citations });
  sse.end();
}

async function askBlocking(ctx) {
  const body = await readJson(ctx.req);
  const { words, text } = parseMagic(body.question);
  if (preStreamError(ctx, body, words)) return;
  const answer = pickAnswer(words, text, Number(body.search_space_id), null);
  await delay(3000);
  return sendJson(ctx.res, 200, { answer: finalAnswerText(answer), citations: answer.citations, logs: [] });
}

// ---------------------------------------------------------------------------
// Invites, materials, reports
// ---------------------------------------------------------------------------

function inviteFor(code) {
  const key = Object.keys(INVITES).find((k) => k.toLowerCase() === String(code).toLowerCase());
  return key ? INVITES[key] : null;
}

async function resolveInvite(ctx, code) {
  const inv = inviteFor(code);
  if (inv?.delayMs) await delay(inv.delayMs);
  if (!inv) return sendDetail(ctx.res, 404, "Invalid or expired invite link");
  return sendJson(ctx.res, 200, {
    search_space_id: inv.search_space_id,
    course_name: inv.course_name,
    role: inv.role,
  });
}

async function redeemInvite(ctx, code) {
  const inv = inviteFor(code);
  await delay(800);
  if (!inv) return sendDetail(ctx.res, 404, "Invalid or expired invite link");
  if (inv.redeemFails) return sendDetail(ctx.res, 500, "Failed to redeem invite link: (mock) database error");
  const st = student(ctx.who.persona);
  st.enrolled = st.enrolled ?? new Set();
  st.enrolled.add(inv.search_space_id);
  return sendJson(ctx.res, 200, {
    success: true,
    search_space_id: inv.search_space_id,
    role: inv.role,
    course_name: inv.course_name,
  });
}

function fileUrl(ctx) {
  const { url, req, res } = ctx;
  const upload = url.searchParams.get("upload_id");
  const doc = url.searchParams.get("doc_id");
  if (!upload && !doc) return sendDetail(res, 400, "Provide upload_id or doc_id");
  if (upload === "599") return sendDetail(res, 404, "No source file stored for this material");
  const origin = `http://${req.headers.host || "127.0.0.1:8787"}`;
  const q = upload ? `upload_id=${encodeURIComponent(upload)}` : `doc_id=${encodeURIComponent(doc)}`;
  return sendJson(res, 200, { url: `${origin}/__mock/sample.pdf?${q}`, expires_in: 300 });
}

function getReport(ctx, id) {
  const report = AI_USE_REPORTS[id];
  if (!report) return sendDetail(ctx.res, 404, "Report not found");
  return sendJson(ctx.res, 200, report);
}

function getReportPdf(ctx, id) {
  if (!AI_USE_REPORTS[id]) return sendDetail(ctx.res, 404, "Report not found");
  if (id === "r-nomd") {
    ctx.res.writeHead(500, { "Content-Type": "text/plain" });
    return ctx.res.end("PDF rendering failed: (mock) weasyprint unavailable");
  }
  const pdf = samplePdf(`AI-use report ${id}`);
  ctx.res.writeHead(200, {
    "Content-Type": "application/pdf",
    "Content-Length": pdf.length,
    "Content-Disposition": `attachment; filename="ai-use-report-${id}.pdf"`,
  });
  return ctx.res.end(pdf);
}

async function createReport(ctx, chatId) {
  await delay(1500);
  return sendJson(ctx.res, 200, { ...AI_USE_REPORTS["r-good"], chat_id: chatId });
}

// ---------------------------------------------------------------------------

/** Route table entry: [method, regex, handler(ctx, ...groups), {public}] */
export const HOOT_ROUTES = [
  ["GET", /^\/my-classes$/, myClasses],
  [
    "GET",
    /^\/classes$/,
    (ctx) => sendJson(ctx.res, 200, CLASSES.map(({ id, slug, name, subject_name }) => ({ id, slug, name, subject_name }))),
  ],
  ["GET", /^\/chats$/, listChats],
  ["GET", /^\/chats\/([^/]+)$/, getChat],
  ["DELETE", /^\/chats\/([^/]+)$/, deleteChat],
  ["POST", /^\/chats\/([^/]+)$/, createChat],
  ["POST", /^\/ask\/stream$/, askStream],
  ["POST", /^\/ask$/, askBlocking],
  ["GET", /^\/invite-links\/resolve\/([^/]+)$/, resolveInvite, { public: true }],
  ["POST", /^\/invite-links\/redeem\/([^/]+)$/, redeemInvite],
  ["GET", /^\/materials\/file-url$/, fileUrl],
  ["GET", /^\/reports\/ai-use\/([^/]+)\.pdf$/, getReportPdf],
  ["GET", /^\/reports\/ai-use\/([^/]+)$/, getReport],
  ["POST", /^\/reports\/ai-use\/([^/]+)$/, createReport],
];
