import { describe, expect, it } from "vitest";
import { askRequestSchema, limits } from "@/lib/inputs/contract";
import type { BoardEvent, Shape, SpeechItem } from "@/lib/inputs/contract";
import { add, rect, remove } from "./tests/shapes";
import { append, toWork } from "./index";

const render = { data_url: "data:image/png;base64,iVBORw0KGgo=", width: 1_000, height: 1_000 };

const workOf = (events: BoardEvent[], segments: SpeechItem[] = []) => {
  const result = toWork(events, segments, events.length === 0 ? null : render);
  if (!result.ok) throw new Error(result.reason);
  return result.work;
};

const inkIds = (events: BoardEvent[]) => workOf(events).ink.map(({ id }) => id);

const phrases = (count: number): SpeechItem[] =>
  Array.from({ length: count }, (_, n) => ({ id: `s${n}`, t0: n * 1_000, t1: n * 1_000 + 500, text: `w${n}` }));

describe("ink", () => {
  it("describes each shape once, by start time, with no point arrays (TL-5)", () => {
    const stroke: Shape = {
      id: "k2", color: "blue", width: "fine", t0: 100, t1: 180, carried: false,
      kind: "ink", input: "pen", points: [[100, 100, 0.5, 100], [176, 252, 0.6, 180]],
    };
    const label: Shape = {
      id: "k1", color: "ink", width: "medium", t0: 300, t1: 900, carried: false,
      kind: "text", text: "inlet", size: 20, x: 0, y: 0, w: 100, h: 100,
    };
    const work = workOf([add(900, label), add(950, stroke)]);

    expect(work).toEqual({
      sketch: render,
      speech: [],
      ink: [
        {
          id: "k2", t0: 100, t1: 180, kind: "ink", color: "blue",
          bbox: [0.554, 0.413, 0.893, 0.92], text: null, removed_at: null, carried: false,
        },
        {
          id: "k1", t0: 300, t1: 900, kind: "text", color: "ink",
          bbox: [0.107, 0.08, 0.554, 0.413], text: "inlet", removed_at: null, carried: false,
        },
      ],
      confirmed_reading: null,
    });
    expect(
      askRequestSchema.safeParse({ chat_id: "c", search_space_id: 1, question: "", attachments: [], work }).success,
    ).toBe(true);
  });

  it("ignores board events made after the last Done", () => {
    const atDone = [add(10, rect("a"))];
    append(append(atDone, remove(5_000, "a", "erase")), add(6_000, rect("b")));

    expect(workOf(atDone).ink).toMatchObject([{ id: "a", removed_at: null }]);
  });

  it("drops a stroke undone within a second and keeps one undone later or erased", () => {
    const events = [
      add(0, rect("kept")),
      add(1_000, rect("misstroke")),
      remove(1_999, "misstroke", "undo"),
      add(3_000, rect("undone-later")),
      remove(4_000, "undone-later", "undo"),
      add(5_000, rect("erased")),
      remove(5_100, "erased", "erase"),
    ];

    expect(inkIds(events)).toEqual(["kept", "undone-later", "erased"]);
  });

  it("reports when a shape was removed and clears it when restored", () => {
    const events: BoardEvent[] = [add(0, rect("a")), add(10, rect("b")), remove(2_000, "b", "erase")];

    expect(workOf(events).ink).toMatchObject([{ removed_at: null }, { removed_at: 2_000 }]);
    expect(workOf([...events, { t: 3_000, op: "restore", ids: ["b"] }]).ink[1]).toMatchObject({ removed_at: null });
  });

  it("clamps an erased shape outside the render to its edges", () => {
    const events = [add(0, rect("a")), add(10, rect("far", { x: -500, y: 50, w: 550, h: 900 })), remove(20, "far", "erase")];

    expect(workOf(events).ink[1]).toMatchObject({ bbox: [0, 0.5, 0.5, 1] });
  });

  it("marks shapes carried from an earlier turn", () => {
    const events = [add(0, rect("old", { carried: true })), add(10, rect("new", { t0: 10, t1: 10 }))];

    expect(workOf(events).ink).toMatchObject([{ id: "old", carried: true }, { id: "new", carried: false }]);
  });

  it("refuses more than 2,000 items", () => {
    const events = Array.from({ length: limits.inkItems }, (_, n) => add(n, rect(`k${n}`)));

    expect(workOf(events).ink).toHaveLength(2_000);
    expect(toWork(append(events, add(2_000, rect("extra"))), [], render)).toEqual({
      ok: false,
      reason: "too_many_shapes",
    });
  });

  it("sends no ink without a render", () => {
    expect(toWork([add(0, rect("a"))], [], null)).toMatchObject({ ok: true, work: { sketch: null, ink: [] } });
  });
});

describe("speech", () => {
  it("sends phrases by start time and drops empty ones", () => {
    const work = workOf([], [
      { id: "s3", t0: 5_000, t1: 6_000, text: "so it speeds up" },
      { id: "s2", t0: 3_000, t1: 4_000, text: " " },
      { id: "s1", t0: 1_000, t1: 2_000, text: "water enters here" },
    ]);

    expect(work.speech.map(({ id }) => id)).toEqual(["s1", "s3"]);
  });

  it("merges the phrases with the shortest pauses until 500 remain", () => {
    const earlyStarts = new Map([["s1", 600], ["s501", 500_600]]);
    const spoken = phrases(502).map((phrase) => ({ ...phrase, t0: earlyStarts.get(phrase.id) ?? phrase.t0 }));
    const { speech } = workOf([], spoken);

    expect(speech).toHaveLength(500);
    expect(speech[0]).toEqual({ id: "s0", t0: 0, t1: 1_500, text: "w0 w1" });
    expect(speech.at(-1)).toEqual({ id: "s500", t0: 500_000, t1: 501_500, text: "w500 w501" });
    expect(speech.map(({ text }) => text).join(" ")).toBe(spoken.map(({ text }) => text).join(" "));
  });

  it("leaves 500 phrases as they are", () => {
    expect(workOf([], phrases(500)).speech).toEqual(phrases(500));
  });
});

it("reports times past the hour limit as the limit", () => {
  const late = limits.timeMs + 5_000;
  const work = workOf([add(late, rect("a", { t0: 10, t1: late }))], [{ id: "s1", t0: late, t1: late, text: "done" }]);

  expect(work.ink).toMatchObject([{ t0: 10, t1: limits.timeMs }]);
  expect(work.speech).toMatchObject([{ t0: limits.timeMs, t1: limits.timeMs }]);
});
