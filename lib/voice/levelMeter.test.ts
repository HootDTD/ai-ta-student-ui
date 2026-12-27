import { expect, it } from "vitest";
import { follow, stepHeights, waveHeights } from "./levelMeter";

const settled = (decibels: number) => follow(0, 10 ** (decibels / 20), 10_000);

it("draws silence as a row of dots (V-8)", () => {
  expect(new Set(waveHeights([follow(0, 0, 83)], 1_000))).toEqual(new Set([3]));
  expect(stepHeights(follow(0, 0, 250))).toEqual([3, 3, 3, 3, 3]);
});

it("maps the level on a decibel scale and never leaves the meter", () => {
  expect(settled(-36)).toBeCloseTo(0.5);
  expect(settled(-90)).toBe(0);
  expect(settled(0)).toBeCloseTo(1);
});

it("rises faster than it falls", () => {
  const rise = follow(0, 1, 83);
  const fall = 1 - follow(1, 0, 83);
  expect(rise).toBeGreaterThan(fall);
});

it("adds the newest level on the right, in as many bars as fit", () => {
  const heights = waveHeights([0, 1], 60);
  expect(heights).toHaveLength(10);
  expect(heights.slice(-2)).toEqual([3, 20]);
  expect(waveHeights([1], 1_000)).toHaveLength(32);
});

it("lights one step for each fifth of the scale with reduced motion", () => {
  expect(stepHeights(0.6)).toEqual([4, 8, 12, 3, 3]);
  expect(stepHeights(1)).toEqual([4, 8, 12, 16, 20]);
});
