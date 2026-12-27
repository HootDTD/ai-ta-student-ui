import { describe, expect, it } from "vitest";
import { createAudioClock } from "./audioClock";

const SAMPLE_RATE = 48_000;
const CHUNK_FRAMES = SAMPLE_RATE / 10;

const jitter = (index: number) => (index * 37) % 80;

type Recording = { startedAt: number; msPerAudioMs?: number };

const deliver = (clock: ReturnType<typeof createAudioClock>, chunks: number[], { startedAt, msPerAudioMs = 1 }: Recording) => {
  const trueTime = (frame: number) => startedAt + (frame / SAMPLE_RATE) * 1_000 * msPerAudioMs;
  for (const chunk of chunks) {
    const endFrame = (chunk + 1) * CHUNK_FRAMES;
    clock.observe(endFrame, trueTime(endFrame) + jitter(chunk));
  }
  return trueTime;
};

const range = (from: number, to: number) => Array.from({ length: to - from }, (_, index) => from + index);

describe("audio clock", () => {
  it("maps frames to page time within 20 ms when delivery is up to 80 ms late (TL-4)", () => {
    const clock = createAudioClock(SAMPLE_RATE);
    const chunks = range(1, 60);
    const trueTime = deliver(clock, chunks, { startedAt: 2_345.6 });

    for (const chunk of chunks) {
      const frame = chunk * CHUNK_FRAMES;
      expect(Math.abs(clock.pageTime(frame) - trueTime(frame))).toBeLessThan(20);
    }
  });

  it.each([0.9998, 1.0002])("stays within 20 ms over 10 minutes when the clocks run at a ratio of %f (TL-4)", (msPerAudioMs) => {
    const clock = createAudioClock(SAMPLE_RATE);
    const trueTime = deliver(clock, range(0, 6_000), { startedAt: 0, msPerAudioMs });
    const frame = 5_990 * CHUNK_FRAMES;

    expect(Math.abs(clock.pageTime(frame) - trueTime(frame))).toBeLessThan(20);
  });

  it("follows the page clock across an interruption from the first chunk after a reset (TL-4)", () => {
    const clock = createAudioClock(SAMPLE_RATE);
    const before = deliver(clock, range(1, 60), { startedAt: 0 });
    clock.reset();
    expect(Math.abs(clock.pageTime(CHUNK_FRAMES) - before(CHUNK_FRAMES))).toBeLessThan(20);

    const after = deliver(clock, range(65, 67), { startedAt: 2_000 });
    const frame = 66 * CHUNK_FRAMES;
    expect(Math.abs(clock.pageTime(frame) - after(frame))).toBeLessThan(20);
  });
});
