import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import {
  askEventSchema,
  askRequestSchema,
  chatWorkSchema,
  liveEventSchema,
  observeRequestSchema,
  speechStatusSchema,
  speechTokenRequestSchema,
  speechTokenSchema,
} from "./index";

const directory = join(import.meta.dirname, "../../../tests/fixtures/contract");
const read = (name: string) => readFileSync(join(directory, name), "utf8");
const parseJson = (text: string): unknown => JSON.parse(text);
const readJson = (name: string) => parseJson(read(name));

const acceptedRequests = [
  "ask.typed.json",
  "ask.photo-only.json",
  "ask.work-turn.json",
  "ask.sketch-only.json",
  "ask.speech-only.json",
  "ask.confirmed-reading.json",
];

const rejectedRequests = [
  { file: "ask.nothing-asked.json", path: "question", reason: "nothing was asked" },
  { file: "work.ink-without-sketch.json", path: "work.ink", reason: "ink without a sketch" },
  { file: "work.sketch-not-png.json", path: "work.sketch.data_url", reason: "sketch is not a PNG" },
  { file: "work.sketch-too-large.json", path: "work.sketch.data_url", reason: "sketch is too large" },
  { file: "work.sketch-too-wide.json", path: "work.sketch.width", reason: "<=2048" },
  { file: "work.t0-after-t1.json", path: "work.speech.0.t0", reason: "t0 is after t1" },
  { file: "work.time-over-limit.json", path: "work.speech.0.t1", reason: "<=3600000" },
  { file: "work.too-many-ink-items.json", path: "work.ink", reason: "<=2000 items" },
  { file: "work.too-many-segments.json", path: "work.speech", reason: "<=500 items" },
];

const messages = [
  { file: "speech.status.json", schema: speechStatusSchema },
  { file: "speech.token-request.json", schema: speechTokenRequestSchema },
  { file: "speech.token.json", schema: speechTokenSchema },
];

const observeRequests = ["live.board-request.json", "live.speech-only-request.json"];

const liveResponses = [
  { file: "live.hint.sse", event: "reaction" },
  { file: "live.quiet.sse", event: "quiet" },
];

const eventNames = ["status", "interpretation", "answer", "error"];

const transcripts = [
  {
    file: "steps.work-turn.sse",
    events: ["understanding", "interpretation", "retrieving", "analyzing", "formatting", "answer"],
  },
  { file: "steps.sketch-unreadable.sse", events: ["understanding", "sketch_unreadable"] },
  { file: "steps.no-interpretation.sse", events: ["retrieving", "analyzing", "formatting", "answer"] },
];

const parseFrame = (frame: string) => {
  const [, event, data = ""] = /^event: (.+)\ndata: (.+)$/.exec(frame) ?? [];
  return { event, data: parseJson(data) };
};

const describeEvent = (frame: string) => {
  const parsed = askEventSchema.parse(parseFrame(frame));
  if (parsed.event === "status") return parsed.data.stage;
  return parsed.event === "error" ? parsed.data.code : parsed.event;
};

describe("contract fixtures", () => {
  it.each(acceptedRequests)("accepts %s", (file) => {
    const body = readJson(file);
    expect(askRequestSchema.parse(body)).toEqual(body);
  });

  it.each(rejectedRequests)("rejects $file because $reason", ({ file, path, reason }) => {
    const issues = askRequestSchema.safeParse(readJson(file)).error?.issues ?? [];
    expect(issues.map((issue) => issue.path.join("."))).toEqual([path]);
    expect(issues.map((issue) => issue.message).join()).toContain(reason);
  });

  it.each(observeRequests)("accepts %s", (file) => {
    const body = readJson(file);
    expect(observeRequestSchema.parse(body)).toEqual(body);
  });

  it.each(liveResponses)("accepts the $event in $file", ({ file, event }) => {
    const sent = parseFrame(read(file).trimEnd());
    expect(sent.event).toBe(event);
    expect(liveEventSchema.parse(sent)).toEqual(sent);
  });

  it("accepts live.reaction.json", () => {
    const reaction = { event: "reaction", data: readJson("live.reaction.json") };
    expect(liveEventSchema.parse(reaction)).toEqual(reaction);
  });

  it.each(messages)("accepts $file", ({ file, schema }) => {
    const message = readJson(file);
    expect(schema.parse(message)).toEqual(message);
  });

  it("accepts the stored work of chat.with-work.json", () => {
    const { turns } = z.object({ turns: z.array(z.object({ work: z.unknown().optional() })) }).parse(readJson("chat.with-work.json"));
    const stored = turns.flatMap(({ work }) => (work === undefined ? [] : [work]));
    expect(stored).toHaveLength(2);
    expect(stored.map((work) => chatWorkSchema.parse(work))).toEqual(stored);
  });

  it.each(eventNames)("accepts event.%s.json", (event) => {
    expect(askEventSchema.safeParse({ event, data: readJson(`event.${event}.json`) }).error).toBeUndefined();
  });

  it.each(transcripts)("accepts every event of $file", ({ file, events }) => {
    const frames = read(file).trimEnd().split("\n\n");
    expect(frames.map(describeEvent)).toEqual(events);
  });

  it("leaves no fixture untested", () => {
    const tested = [
      ...acceptedRequests,
      ...observeRequests,
      "live.reaction.json",
      "chat.with-work.json",
      ...[...rejectedRequests, ...messages, ...liveResponses, ...transcripts].map(({ file }) => file),
      ...eventNames.map((event) => `event.${event}.json`),
    ];
    const present = readdirSync(directory);
    expect(present.sort()).toEqual(tested.sort());
  });
});
