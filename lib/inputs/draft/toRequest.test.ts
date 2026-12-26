import { describe, expect, it, vi } from "vitest";
import { limits, type Render, type Sketch } from "@/lib/inputs/contract";
import { add, rect } from "@/lib/inputs/timeline/tests/shapes";
import { turnToWork } from "./toRequest";
import { EMPTY_TURN } from "./workDraft";

vi.mock("@/lib/inputs/dom/dataUrl", () => ({ toDataUrl: async () => "data:image/png;base64,AAAA" }));

const render: Render = { blob: new Blob([]), width: 128, height: 108 };
const sketchOf = (shapes: number): Sketch => ({
  events: Array.from({ length: shapes }, (_, n) => add(n, rect(`k${n}`))),
  side: "light",
  model: render,
  display: render,
  thumbnail: render,
});

describe("the work of a turn", () => {
  it("carries the picture and ink of the attached sketch, and what was said (B-4)", async () => {
    const turn = {
      ...EMPTY_TURN,
      text: "Look: water enters",
      phrases: [{ segmentId: "s1", start: 6, end: 18 }],
      segments: [{ id: "s1", t0: 0, t1: 900 }],
      sketch: sketchOf(1),
    };
    expect(await turnToWork(turn, null)).toMatchObject({
      sketch: { data_url: "data:image/png;base64,AAAA", width: 128, height: 108 },
      speech: [{ id: "s1", t0: 0, t1: 900, text: "water enters" }],
      ink: [{ id: "k0" }],
      confirmed_reading: null,
    });
  });

  it("joins the parts of a phrase another one was spoken into, without a sketch", async () => {
    const turn = {
      ...EMPTY_TURN,
      text: "water slowly enters",
      phrases: [{ segmentId: "s1", start: 0, end: 5 }, { segmentId: "s1", start: 12, end: 19 }],
      segments: [{ id: "s1", t0: 0, t1: 900 }],
    };
    expect(await turnToWork(turn, null)).toMatchObject({ sketch: null, ink: [], speech: [{ text: "water enters" }] });
  });

  it("carries a corrected reading (S-3)", async () => {
    const confirmed = { lines: ["$p_1 > p_2$"], diagram: [] };
    expect((await turnToWork({ ...EMPTY_TURN, sketch: sketchOf(1) }, confirmed))?.confirmed_reading).toEqual(confirmed);
  });

  it("is refused with more shapes than a turn may carry (E-1)", async () => {
    expect(await turnToWork({ ...EMPTY_TURN, sketch: sketchOf(limits.inkItems + 1) }, null)).toBeNull();
  });
});
