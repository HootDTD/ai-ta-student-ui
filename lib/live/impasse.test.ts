import { describe, expect, it } from "vitest";
import type { BoardEvent } from "@/lib/inputs/contract";
import { drawn, erased, said } from "./tests/live";
import { showsImpasse } from "./impasse";

const redraw = (times: number, xAt: (index: number) => number = () => 0): BoardEvent[] => [
  drawn("0", 1_000),
  ...Array.from({ length: times }, (_, index) => [
    erased(String(index), index * 10_000 + 5_000),
    drawn(String(index + 1), index * 10_000 + 8_000, xAt(index)),
  ]).flat(),
];

const isStuck = (events: BoardEvent[], now = 40_000) => showsImpasse({ events, speech: [] }, now);

describe("saying it (L-5)", () => {
  it.each(["OK, I'm stuck", "I’m still stuck here", "I am really confused", "I don't get it", "I do not know what to do", "I have no idea"])(
    "counts %j", (text) => expect(showsImpasse({ events: [], speech: [said(text, 1_000)] }, 61_000)).toBe(true));

  it.each(["the block is stuck to the ramp", "I'm not stuck", "I don't know the speed yet", "so I get the weight"])(
    "does not count %j", (text) => expect(showsImpasse({ events: [], speech: [said(text, 1_000)] }, 2_000)).toBe(false));

  it("counts for 60 s", () => {
    expect(showsImpasse({ events: [], speech: [said("I'm stuck", 1_000)] }, 61_001)).toBe(false);
  });
});

describe("erasing and redrawing one region (L-5)", () => {
  it("counts the third time, not the second", () => {
    expect(isStuck(redraw(2))).toBe(false);
    expect(isStuck(redraw(3))).toBe(true);
  });

  it("does not count erasing without redrawing", () => {
    expect(isStuck(redraw(3).slice(0, -1))).toBe(false);
  });

  it("does not count three different places", () => {
    expect(isStuck(redraw(3, (index) => index * 500 + 500))).toBe(false);
  });

  it("does not count what was erased more than 60 s ago", () => {
    expect(isStuck(redraw(3), 65_001)).toBe(false);
  });
});
