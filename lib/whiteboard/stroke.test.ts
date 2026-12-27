import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { InkPoint } from "@/lib/inputs/contract";
import { strokeOutline, strokePath } from "./stroke";
import { PathDouble } from "./tests/canvas";
import { ink } from "./tests/shapes";

const wave = (pressure: number): InkPoint[] =>
  Array.from({ length: 30 }, (_, n) => [n * 8, Math.sin(n / 3) * 20, pressure, n * 8]);

const middleWidth = (pressure: number, fields: Parameters<typeof ink>[2]) => {
  const straight = Array.from({ length: 30 }, (_, n): InkPoint => [n * 8, 0, pressure, n * 8]);
  const nearMiddle = strokeOutline(ink("a", straight, fields)).filter(([x]) => x > 80 && x < 160).map(([, y]) => y);
  return Math.max(...nearMiddle) - Math.min(...nearMiddle);
};

describe("stroke outline (W-11)", () => {
  it.each([
    { width: "fine", lightest: 1.2, heaviest: 2.8 },
    { width: "medium", lightest: 2, heaviest: 5 },
    { width: "bold", lightest: 3.5, heaviest: 8.5 },
  ] as const)("a $width pen stroke follows pressure", ({ width, lightest, heaviest }) => {
    expect(middleWidth(0, { width })).toBeCloseTo(lightest);
    expect(middleWidth(1, { width })).toBeCloseTo(heaviest);
  });

  it.each(["touch", "mouse"] as const)("ignores the pressure reported by %s", (input) => {
    expect(strokeOutline(ink("a", wave(0), { input }))).toEqual(strokeOutline(ink("a", wave(1), { input })));
  });

  it.each(["touch", "mouse"] as const)("keeps a quick %s stroke close to its named width", (input) => {
    expect(middleWidth(0, { input })).toBeCloseTo(2.975);
  });

  it.each(["pen", "touch", "mouse"] as const)("a %s stroke does not change on release", (input) => {
    const stored = wave(0.6);
    const predicted: InkPoint[] = [[245, 30, 0.6, 250], [255, 40, 0.6, 258]];
    const lastFrame = strokeOutline(ink("live", stored, { input }));
    const released = strokeOutline(ink("a", stored, { input, t1: 232 }));

    expect(strokeOutline(ink("live", [...stored, ...predicted], { input }))).not.toEqual(released);
    expect(released).toEqual(lastFrame);
  });

  it("reaches the newest stored point on every frame", () => {
    const points = wave(0.5);
    for (let count = 2; count <= points.length; count += 1) {
      const stored = points.slice(0, count);
      const [tipX = 0] = stored.at(-1) ?? [];
      const reached = Math.max(...strokeOutline(ink("a", stored)).map(([x]) => x));
      expect(reached).toBeGreaterThanOrEqual(tipX);
    }
  });
});

describe("stroke path", () => {
  beforeEach(() => { vi.stubGlobal("Path2D", PathDouble); });
  afterEach(() => { vi.unstubAllGlobals(); });

  it.each([
    { input: "pen", pressures: [0.5], diameter: 3.5 },
    { input: "pen", pressures: [0.2, 1, 0.4], diameter: 5 },
    { input: "touch", pressures: [0], diameter: 3.5 },
    { input: "mouse", pressures: [0.5, 0.5], diameter: 3.5 },
  ] as const)("a $input contact that does not move is a round dot ($pressures)", ({ input, pressures, diameter }) => {
    const points = pressures.map((pressure, n): InkPoint => [5, 6, pressure, n * 8]);
    expect(strokePath(ink("a", points, { input }))).toMatchObject({
      calls: [{ name: "arc", args: [5, 6, expect.closeTo(diameter / 2), 0, 2 * Math.PI] }],
    });
  });

  it("is built once for each version of a shape", () => {
    const shape = ink("a", wave(0.5));
    expect(strokePath(shape)).toBe(strokePath(shape));
    expect(strokePath({ ...shape })).not.toBe(strokePath(shape));
  });
});
