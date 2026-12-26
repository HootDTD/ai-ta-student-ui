// Hoot chat-history fixtures (GET /chats, GET /chats/{id}).
//
// List rows are `{ chat_id, search_space_id, title, turn_count, created_at,
// updated_at }`, newest first, where `title` is the first user turn cut to 120
// characters (ai-ta-backend/chats/routes.py). A loaded chat is
// `{ chat_id, meta, memory_summary, turns: [...] }` (chats/service.py).
//
// Ages are relative to the moment the mock starts, so the sidebar always shows
// "Just now", minutes, hours, days and week-old entries.

import { CLASS_BY_ID } from "./classes.mjs";
import { SEEDED_SKETCH_ONLY, SEEDED_WORK } from "./inputs.mjs";
import { HOOT_ANSWERS, finalAnswerText } from "./hoot-answers.mjs";
import { DAY, HOUR, MINUTE } from "../lib/util.mjs";

const MODEL = "mock-tutor-1";

// 120 characters exactly once trimmed by the backend's [:120] title cut.
const LONG_QUESTION =
  "Can you walk me through, step by step and with every intermediate line shown, how to evaluate the integral of x squared times e to the x using integration by parts twice, and then check the answer by differentiating?";

/**
 * `turns` is a list of [question, answerKey] pairs, with the stored work third when the question was sketched or spoken.
 * Flags: zeroTurns (listed with turn_count 0, the UI filters it out),
 * missing (listed, but loading it 404s), noDelete (deleting it 500s),
 * attachments (names of images attached to the first user turn).
 */
const SEED = [
  // --- class 101, Calculus II ---------------------------------------------
  { id: "chat-just-now", classId: 101, age: 20 * 1000, turns: [["Why?", "short"]] },
  {
    id: "chat-two-turn",
    classId: 101,
    age: 4 * MINUTE,
    turns: [["What is an improper integral?", "short"]],
  },
  {
    id: "chat-long-title",
    classId: 101,
    age: 38 * MINUTE,
    turns: [
      [LONG_QUESTION, "long"],
      ["Which factor should be u for x cos x?", "steps"],
    ],
  },
  {
    id: "chat-thirty-turns",
    classId: 101,
    age: 2 * HOUR,
    turns: [
      ["How do I test an alternating series for convergence?", "steps"],
      ["What is an improper integral?", "short"],
      ["Derive the integration by parts formula and use it on x^2 e^x", "long"],
      ["Compare the ratio test and the root test", "table"],
      ["Show me the trapezoidal rule as code", "code"],
      ["Where in the course materials is integration by parts covered?", "cite"],
      ["Is the harmonic series convergent?", "short"],
      ["How do I decide between absolute and conditional convergence?", "steps"],
      ["Can you derive the reduction formula for x^n e^x?", "long"],
      ["Which test should I use for n!/n^n?", "table"],
      ["What's the capital of France?", "offtopic"],
      ["What does the syllabus say about the final exam date?", "notfound"],
      ["How accurate is the trapezoidal rule with n = 4?", "code"],
      ["Which sources should I re-read before the midterm?", "cite"],
      ["Give me the steps for the alternating series test once more", "steps"],
    ],
  },
  {
    id: "chat-attachments",
    classId: 101,
    age: 7 * HOUR,
    attachments: ["problem-3b.png", "my-working.jpg"],
    turns: [
      ["Is my working for problem 3b right?", "steps"],
      ["", "short"],
    ],
  },
  { id: "chat-table", classId: 101, age: 1 * DAY, turns: [["Ratio test vs root test?", "table"]] },
  {
    id: "chat-missing",
    classId: 101,
    age: 2 * DAY,
    missing: true,
    turns: [["(mock) This chat is listed, but loading it returns 404", "short"]],
  },
  {
    id: "chat-nodelete",
    classId: 101,
    age: 3 * DAY,
    noDelete: true,
    turns: [["(mock) Deleting this chat returns 500", "short"]],
  },
  { id: "chat-code", classId: 101, age: 4 * DAY, turns: [["Trapezoidal rule in Python", "code"]] },
  { id: "chat-zero-turns", classId: 101, age: 5 * DAY, zeroTurns: true, turns: [] },
  {
    id: "chat-refusals",
    classId: 101,
    age: 6 * DAY,
    turns: [
      ["Who won the football last night?", "offtopic"],
      ["What is on the final exam?", "notfound"],
    ],
  },
  { id: "chat-cite", classId: 101, age: 8 * DAY, turns: [["Where is integration by parts covered?", "cite"]] },
  {
    id: "chat-stress",
    classId: 101,
    age: 12 * DAY,
    turns: [["Formatting stress test (every delimiter and Markdown construct)", "stress"]],
  },
  { id: "chat-partial-fractions", classId: 101, age: 20 * DAY, turns: [["How do I set up partial fractions for 1/(x^2 - 4)?", "steps"]] },
  { id: "chat-u-sub", classId: 101, age: 35 * DAY, turns: [["u-sub", "short"]] },
  { id: "chat-oldest", classId: 101, age: 61 * DAY, turns: [["Derive integration by parts", "long"]] },

  // --- class 102, Fluid Mechanics ------------------------------------------
  {
    id: "chat-bernoulli",
    classId: 102,
    age: 3 * HOUR,
    turns: [
      ["Why does the pressure drop where the pipe narrows?", "fluids"],
      ["What is continuity?", "short"],
    ],
  },
  {
    id: "chat-with-work",
    classId: 102,
    age: 5 * HOUR,
    turns: [
      ["water enters here and it speeds up in the narrow part so the pressure goes up", "fluids", SEEDED_WORK],
      ["", "fluids", SEEDED_SKETCH_ONLY],
    ],
  },
  { id: "chat-fluids-old", classId: 102, age: 9 * DAY, turns: [["Derive Bernoulli's equation", "fluids"]] },

  // --- class 103, Macroeconomics -------------------------------------------
  {
    id: "chat-gdp",
    classId: 103,
    age: 26 * HOUR,
    turns: [["GDP went from $18.2 trillion to $19.5 trillion. How much of that is real growth?", "money"]],
  },
  // classes 104 and 105 deliberately have no history ("No previous chats").
];

function buildTurns(seed, createdAtMs) {
  const turns = [];
  let t = createdAtMs;
  seed.turns.forEach(([question, answerKey, sent], i) => {
    const answer = HOOT_ANSWERS[answerKey];
    const isFirst = i === 0;
    const attachments =
      seed.attachments && (isFirst || question === "")
        ? seed.attachments.slice(0, isFirst ? 2 : 1).map((name) => ({
            name,
            mime: name.endsWith(".png") ? "image/png" : "image/jpeg",
          }))
        : [];
    turns.push({
      turn_id: `${seed.id}-t${i * 2}`,
      role: "user",
      // The backend stores a placeholder for an image or a sketch with no text.
      content: question || (sent ? "[sketched question]" : "[image-only question]"),
      created_at: new Date(t).toISOString(),
      model: null,
      tool_name: null,
      tool_inputs: null,
      // Stored attachments are `{ name, mime }` only: no data URL comes back.
      attachments,
      citations: [],
      ...(sent && { work: sent.work }),
    });
    t += 9 * 1000;
    turns.push({
      turn_id: `${seed.id}-t${i * 2 + 1}`,
      role: "assistant",
      content: finalAnswerText(answer),
      created_at: new Date(t).toISOString(),
      model: MODEL,
      tool_name: null,
      tool_inputs: null,
      attachments: [],
      citations: answer.citations,
    });
    t += 70 * 1000;
  });
  return turns;
}

/** Fresh, mutable chat records for one persona. */
export function seedChats(now = Date.now()) {
  return SEED.map((seed) => {
    const updatedAt = now - seed.age;
    const span = Math.max(seed.turns.length, 1) * 80 * 1000;
    const createdAt = updatedAt - span;
    const cls = CLASS_BY_ID.get(seed.classId);
    return {
      chat_id: seed.id,
      search_space_id: seed.classId,
      created_at: new Date(createdAt).toISOString(),
      updated_at: new Date(updatedAt).toISOString(),
      meta: {
        search_space_id: seed.classId,
        class_name: cls?.name ?? "",
        subject_name: cls?.subject_name ?? "",
      },
      memory_summary: "",
      turns: buildTurns(seed, createdAt),
      sketches: new Map(seed.turns.flatMap(([, , sent], i) => (sent ? [[`${seed.id}-t${i * 2}`, sent.sketchPng]] : []))),
      zeroTurns: Boolean(seed.zeroTurns),
      missing: Boolean(seed.missing),
      noDelete: Boolean(seed.noDelete),
    };
  });
}

export const CHAT_MODEL = MODEL;
