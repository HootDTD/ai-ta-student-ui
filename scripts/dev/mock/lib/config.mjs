// Runtime switches for the mock backend, and the "magic word" parser.
//
// Three ways to flip a switch, none of which needs a code edit:
//   1. environment variables when the mock starts (MOCK_SPEED=0 ...),
//   2. the control plane while it runs (GET /__mock/set?speed=0),
//   3. magic words typed into either composer ("/slow", "/err frozen").
// README.md lists every switch.

const TURN_PROFILES = ["normal", "slow", "fast"];
const AUTH_MODES = ["lenient", "strict"];
const SPEECH_MODES = ["on", "off", "503", "429"];
const READING_MODES = ["on", "unreadable", "empty", "429", "502"];
export const EMPTY_KINDS = ["classes", "chats", "concepts", "problems", "progress"];

function envValue(name) {
  const raw = process.env[name];
  return typeof raw === "string" && raw.trim() !== "" ? raw.trim() : undefined;
}

function defaults() {
  return {
    /** Multiplier on every artificial delay. 0 = instant, 1 = realistic. */
    speed: 1,
    /** lenient: any bearer works. strict: only tokens this mock minted. */
    auth: "lenient",
    /** Persona used for a bearer this mock did not mint (lenient mode). */
    persona: "maya",
    /** Default pacing of an Apollo teaching turn. */
    turn: "normal",
    /** Fixed wait for every Done grade in ms; null = realistic default. */
    gradeDelayMs: null,
    /** Forced Done outcome for every session; null = decided per session. */
    done: null,
    /** Collections forced empty for every persona. */
    empty: [],
    /** One-shot failure: { prefix, outcome } consumed by the next match. */
    fail: null,
    /** Forced Apollo level (1-5) on GET /apollo/progress; null = fixture. */
    level: null,
    /** Forced Hoot answer key for every question; null = route by content. */
    hoot: null,
    /** Transcription: on; off = not configured; 503 or 429 = offered, but every token request fails that way. */
    speech: "on",
    /** POST /work/read: on; unreadable = 422; empty = a reading with nothing in it; 429 or 502 = that refusal. */
    reading: "on",
    /** Apollo stages the courses serve, e.g. [1,2,3,4,5]; empty = stages off. */
    stages: [],
    /** Every session serves one long problem statement (about 1,000 characters, with a table). */
    longproblem: false,
    /** Every session serves a statement with a list, maths and a wide table. */
    tableproblem: false,
    /** A problem id pulled from circulation, for stage sessions. */
    withdrawn: null,
    /** Stage sessions start already finished (recap or graded report). */
    finished: false,
    /** Lifetime of minted access tokens, seconds. */
    tokenTtlSec: 3600,
    /** Print one line per request. */
    log: true,
  };
}

export const config = defaults();

/** Apply one `key=value` setting. Returns an error string, or null. */
export function applySetting(key, rawValue) {
  const value = String(rawValue ?? "").trim();
  const lower = value.toLowerCase();
  const off = lower === "" || lower === "none" || lower === "auto" || lower === "default" || lower === "off";
  switch (key) {
    case "speed": {
      const n = Number(value);
      if (!Number.isFinite(n) || n < 0) return "speed must be a number >= 0";
      config.speed = n;
      return null;
    }
    case "auth":
      if (!AUTH_MODES.includes(lower)) return `auth must be one of ${AUTH_MODES.join(", ")}`;
      config.auth = lower;
      return null;
    case "persona":
      config.persona = off ? "maya" : lower;
      return null;
    case "turn":
      if (off) {
        config.turn = "normal";
        return null;
      }
      if (!TURN_PROFILES.includes(lower)) return `turn must be one of ${TURN_PROFILES.join(", ")}`;
      config.turn = lower;
      return null;
    case "grade":
    case "gradeDelayMs": {
      if (off || lower === "normal") {
        config.gradeDelayMs = null;
        return null;
      }
      if (lower === "slow") {
        config.gradeDelayMs = 20000;
        return null;
      }
      if (lower === "fast") {
        config.gradeDelayMs = 150;
        return null;
      }
      const n = Number(value);
      if (!Number.isFinite(n) || n < 0) return "grade must be slow, fast, normal or a number of ms";
      config.gradeDelayMs = n;
      return null;
    }
    case "done":
      config.done = off ? null : lower;
      return null;
    case "empty": {
      if (off) {
        config.empty = [];
        return null;
      }
      const kinds = lower.split(",").map((s) => s.trim()).filter(Boolean);
      const bad = kinds.filter((k) => !EMPTY_KINDS.includes(k));
      if (bad.length) return `empty accepts ${EMPTY_KINDS.join(", ")} (got ${bad.join(", ")})`;
      config.empty = kinds;
      return null;
    }
    case "fail": {
      if (off) {
        config.fail = null;
        return null;
      }
      const idx = value.lastIndexOf(":");
      if (idx <= 0) return "fail must look like /apollo/sessions:pool_exhausted or /my-classes:500";
      config.fail = { prefix: value.slice(0, idx), outcome: value.slice(idx + 1).toLowerCase() };
      return null;
    }
    case "level": {
      if (off) {
        config.level = null;
        return null;
      }
      const n = Number(value);
      if (!Number.isInteger(n) || n < 1 || n > 5) return "level must be 1-5";
      config.level = n;
      return null;
    }
    case "stages": {
      if (off) {
        config.stages = [];
        return null;
      }
      const stages = value.split(",").map(Number);
      if (!stages.every((n) => Number.isInteger(n) && n >= 1 && n <= 5)) return "stages must be numbers 1-5";
      config.stages = [...new Set(stages)].sort();
      return null;
    }
    case "withdrawn":
      config.withdrawn = off ? null : value;
      return null;
    case "finished":
      config.finished = !off && lower !== "0" && lower !== "false";
      return null;
    case "longproblem":
      config.longproblem = !off && lower !== "0" && lower !== "false";
      return null;
    case "tableproblem":
      config.tableproblem = !off && lower !== "0" && lower !== "false";
      return null;
    case "hoot":
      config.hoot = off ? null : lower;
      return null;
    case "speech":
      if (!SPEECH_MODES.includes(lower)) return `speech must be one of ${SPEECH_MODES.join(", ")}`;
      config.speech = lower;
      return null;
    case "reading":
      if (!READING_MODES.includes(lower)) return `reading must be one of ${READING_MODES.join(", ")}`;
      config.reading = lower;
      return null;
    case "tokenTtlSec": {
      const n = Number(value);
      if (!Number.isFinite(n) || n <= 0) return "tokenTtlSec must be a positive number";
      config.tokenTtlSec = n;
      return null;
    }
    case "log":
      config.log = !(lower === "0" || lower === "false" || lower === "off");
      return null;
    default:
      return `unknown setting "${key}"`;
  }
}

const ENV_MAP = {
  MOCK_SPEED: "speed",
  MOCK_AUTH: "auth",
  MOCK_PERSONA: "persona",
  MOCK_TURN: "turn",
  MOCK_GRADE: "grade",
  MOCK_DONE: "done",
  MOCK_EMPTY: "empty",
  MOCK_LEVEL: "level",
  MOCK_HOOT: "hoot",
  MOCK_TOKEN_TTL: "tokenTtlSec",
  MOCK_STAGES: "stages",
  MOCK_LOG: "log",
};

/** Reset to defaults, then re-apply the environment the mock started with. */
export function resetConfig() {
  Object.assign(config, defaults());
  const problems = [];
  for (const [envName, key] of Object.entries(ENV_MAP)) {
    const value = envValue(envName);
    if (value === undefined) continue;
    const err = applySetting(key, value);
    if (err) problems.push(`${envName}: ${err}`);
  }
  return problems;
}

export function isEmptyForced(kind) {
  return config.empty.includes(kind);
}

/** Scale a realistic delay by the global speed multiplier. */
export function scaled(ms) {
  return Math.round(ms * config.speed);
}

export function serverPort() {
  const raw = envValue("MOCK_PORT");
  const n = Number(raw);
  return Number.isInteger(n) && n > 0 && n < 65536 ? n : 8787;
}

// ---------------------------------------------------------------------------
// Magic words
// ---------------------------------------------------------------------------

// Words that take an argument, either glued ("/err:frozen") or as the next
// word ("/err frozen").
const WORDS_WITH_ARG = new Set(["err", "err-pre", "err-after-reply", "grade", "band", "pending", "http"]);

const MAGIC_RE = /(^|\s)\/([a-z][a-z0-9-]*)(?:[:=]([a-z0-9_-]+))?(?=\s|$)/gi;

/**
 * Pull magic words out of a composer message.
 *
 * Returns `{ words, text }`: `words` maps each lower-cased word to its
 * argument (or `true`), `text` is the message with the magic tokens removed.
 * A leading slash followed by letters is the whole grammar, so ordinary
 * student maths such as "1/x" or "a / b" is never mistaken for a switch.
 */
export function parseMagic(message) {
  const words = new Map();
  const source = String(message ?? "");
  const pieces = [];
  let last = 0;
  MAGIC_RE.lastIndex = 0;
  let match;
  while ((match = MAGIC_RE.exec(source)) !== null) {
    const name = match[2].toLowerCase();
    let arg = match[3] ? match[3].toLowerCase() : true;
    let end = match.index + match[0].length;
    if (arg === true && WORDS_WITH_ARG.has(name)) {
      const rest = /^\s+([a-z0-9_-]+)/i.exec(source.slice(end));
      if (rest) {
        arg = rest[1].toLowerCase();
        end += rest[0].length;
        MAGIC_RE.lastIndex = end;
      }
    }
    words.set(name, arg);
    pieces.push(source.slice(last, match.index + match[1].length));
    last = end;
  }
  pieces.push(source.slice(last));
  return { words, text: pieces.join("").replace(/\s+/g, " ").trim() };
}
