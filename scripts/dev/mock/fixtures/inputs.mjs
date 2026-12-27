// Whiteboard, speech and Live fixtures, taken from the contract bodies in tests/fixtures/contract.

import { readFileSync } from "node:fs";

const contract = (name) => JSON.parse(readFileSync(new URL(`../../../../tests/fixtures/contract/${name}`, import.meta.url), "utf8"));

const READING = contract("chat.with-work.json").turns[0].work.reading;
const SENT_WORK = contract("ask.work-turn.json").work;

/** Fixed per code: sent on the stream and stored as the assistant turn, never exception text. */
export const WORK_ERRORS = {
  sketch_unreadable: contract("event.error.json").message,
  pipeline_failed: "[error] Hoot could not finish this answer.",
};

/** What Hoot read, or the student's correction of it. */
export function readingOf({ confirmed_reading: confirmed }) {
  if (!confirmed) return READING;
  return {
    summary: `Corrected by you: ${[...confirmed.diagram, ...confirmed.lines].join("; ")}`,
    lines: confirmed.lines.map((text) => ({ text, confidence: "high" })),
    diagram: confirmed.diagram,
    conflicts: [],
  };
}

/** What POST /work/read answers: mathematics as a student would type it, one line the reader was unsure of. */
export const TYPED_READING = {
  summary: "You wrote two lines and drew a pipe that narrows.",
  lines: [
    { text: "A1 v1 = A2 v2", confidence: "high" },
    { text: "v2 = 4 v1", confidence: "low" },
  ],
  diagram: ["a pipe that narrows from left to right, in ink"],
  conflicts: [],
};

/** A sent `work` as the backend keeps it: `work` goes out with the chat, `sketchPng` only from its own endpoint. */
export function storedWork({ speech, ink, sketch }, reading) {
  return {
    work: { speech, ink, sketch: sketch && { width: sketch.width, height: sketch.height }, reading },
    sketchPng: sketch && Buffer.from(sketch.data_url.split(",")[1], "base64"),
  };
}

export const SEEDED_WORK = storedWork(SENT_WORK, READING);
export const SEEDED_SKETCH_ONLY = storedWork({ ...SENT_WORK, speech: [] }, READING);

/** Live: a hint when asked or stuck, one acknowledgement, then quiet. */
export function liveReaction({ seq, asked, impasse, work, recent_reactions: recent }) {
  const target = work.ink.at(-1)?.id ?? null;
  if (asked || impasse) return { ...contract("live.reaction.json"), seq, target };
  if (recent.length === 0) return { seq, kind: "acknowledge", text: "I can see where the water enters.", target };
  return null;
}
