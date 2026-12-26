import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { add, rect, remove } from "./tests/shapes";
import { clockTime, lastTime, now, startClock } from "./index";

let pageTime = 0;

beforeEach(() => {
  vi.spyOn(performance, "now").mockImplementation(() => pageTime);
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("turn clock", () => {
  it("starts at zero and counts whole milliseconds of page time (TL-1)", () => {
    pageTime = 5_000.4;
    const clock = startClock(0);
    expect(now(clock)).toBe(0);

    pageTime = 6_234.9;
    expect(now(clock)).toBe(1_235);
    expect(clockTime(clock, 5_100.6)).toBe(100);
  });

  it("counts a time from just before the clock started as its start", () => {
    pageTime = 5_000;
    expect(clockTime(startClock(0), 4_984)).toBe(0);
  });

  it("resumes after a reload from the latest stored time (TL-7)", () => {
    const events = [add(1_000, rect("a")), remove(9_000, "a", "erase")];
    const segments = [{ id: "s1", t0: 7_000, t1: 8_500 }];
    pageTime = 40;
    const clock = startClock(lastTime(events, segments));

    pageTime = 540;
    expect(now(clock)).toBe(9_500);
  });

  it("takes the latest stored time from speech when it ends after the last stroke", () => {
    expect(lastTime([add(1_000, rect("a"))], [{ id: "s1", t0: 7_000, t1: 8_500 }])).toBe(8_500);
    expect(lastTime([], [])).toBe(0);
  });
});
