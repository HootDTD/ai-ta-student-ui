// Small shared helpers for the mock backend. Node built-ins only.

import { createHash, randomBytes } from "node:crypto";

export function sleep(ms) {
  if (!(ms > 0)) return Promise.resolve();
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function clone(value) {
  return value === undefined ? undefined : JSON.parse(JSON.stringify(value));
}

export function randomId(bytes = 6) {
  return randomBytes(bytes).toString("hex");
}

/** Stable UUID-shaped id derived from a string (same email -> same user id). */
export function stableUuid(seed) {
  const h = createHash("sha256").update(String(seed)).digest("hex");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`;
}

/** Deterministic PRNG so token chunking is identical on every run. */
export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Split text into small deltas the way a model streams it: 2-7 characters,
 * never aligned to words, so token boundaries land inside `$...$` spans,
 * Markdown table pipes and code fences. That is deliberate: half-written math
 * mid-stream is one of the states the renderer has to survive.
 */
export function chunkText(text, { min = 2, max = 7 } = {}) {
  const rand = mulberry32(text.length * 2654435761);
  const chars = Array.from(text);
  const out = [];
  let i = 0;
  while (i < chars.length) {
    const size = min + Math.floor(rand() * (max - min + 1));
    out.push(chars.slice(i, i + size).join(""));
    i += size;
  }
  return out;
}

export function isoAgo(ms, now = Date.now()) {
  return new Date(now - ms).toISOString();
}

export const MINUTE = 60 * 1000;
export const HOUR = 60 * MINUTE;
export const DAY = 24 * HOUR;

/** First `max` characters, cut at a word boundary when one is close. */
export function clip(text, max) {
  const s = String(text ?? "").trim();
  if (s.length <= max) return s;
  const cut = s.slice(0, max);
  const space = cut.lastIndexOf(" ");
  return (space > max * 0.6 ? cut.slice(0, space) : cut).trim();
}
