import { describe, expect, it } from "vitest";
import { FIXTURE_RATE, readFixture, runWorklet, sine } from "./tests/worklet";

const level = (samples: Float32Array) => Math.sqrt(samples.reduce((sum, x) => sum + x * x, 0) / samples.length);

const risingCrossings = (samples: Float32Array) =>
  samples.filter((x, index) => index > 0 && x >= 0 && (samples.at(index - 1) ?? 0) < 0).length;

const settledChunks = (frequency: number) => runWorklet(sine(frequency, 48_000, 0.4), 48_000).slice(1);

describe("capture worklet", () => {
  it.each([16_000, 44_100, 48_000])("turns 1 s at %i Hz into 100 ms chunks at 24 kHz with contiguous frames", (rate) => {
    const chunks = runWorklet(sine(440, rate, 1.01), rate, 896);

    expect(chunks.map(({ samples }) => samples.length)).toEqual(Array.from({ length: 10 }, () => 2_400));
    expect(chunks.map(({ startFrame }) => startFrame)).toEqual(chunks.map((_, index) => 896 + (index * rate) / 10));
    expect(chunks.map(({ endFrame }) => endFrame)).toEqual(chunks.map((_, index) => 896 + ((index + 1) * rate) / 10));
  });

  it.each([16_000, 44_100, 48_000])("keeps the pitch and level of a tone recorded at %i Hz", (rate) => {
    const samples = Float32Array.from(runWorklet(sine(440, rate, 1.01), rate).flatMap((chunk) => [...chunk.samples]));

    expect(Math.abs(risingCrossings(samples) - 440)).toBeLessThanOrEqual(1);
    expect(level(samples)).toBeCloseTo(0.5 / Math.SQRT2, 2);
  });

  it("removes what 24 kHz cannot represent instead of folding it into the speech range", () => {
    const chunks = settledChunks(16_000);
    expect(Math.max(...chunks.map(({ samples }) => level(samples)))).toBeLessThan(0.01);
    expect(Math.min(...chunks.map(({ rms }) => rms))).toBeCloseTo(0.5 / Math.SQRT2, 2);
  });

  it("measures speech-band energy apart from the overall level", () => {
    const bandShares = (frequency: number) => settledChunks(frequency).map(({ speechBand, rms }) => speechBand / rms);
    expect(Math.min(...bandShares(1_000))).toBeGreaterThan(0.9);
    expect(Math.max(...bandShares(50))).toBeLessThan(0.05);
  });

  it("reports digital silence as exactly zero", () => {
    expect(runWorklet(readFixture("silence"), FIXTURE_RATE).every(({ rms }) => rms === 0)).toBe(true);
  });
});
