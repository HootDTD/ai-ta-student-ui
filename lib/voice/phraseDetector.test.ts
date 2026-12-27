import { describe, expect, it } from "vitest";
import { chunksAt, hold } from "./tests/chunks";
import { FIXTURE_RATE, readFixture, repeat, runWorklet } from "./tests/worklet";
import { createPhraseDetector } from "./phraseDetector";

const ROOM = -65;
const SPEECH = -25;

const talk = (length: number) => hold(SPEECH, length).map((level, index) => (index % 10 === 9 ? ROOM : level));

const detect = (chunks: ReturnType<typeof chunksAt>) => {
  const detector = createPhraseDetector();
  const results = chunks.map((chunk) => ({ chunk, ...detector.push(chunk) }));
  const boundaries = results.flatMap(({ phrase, chunk }) => (phrase === null ? [] : [{ phrase, at: chunk.endFrame }]));
  return { results, boundaries, last: detector.finish() };
};

const seconds = (frame: number) => frame / 48_000;

describe("phrase detector", () => {
  it("ends a phrase after 700 ms of quiet and times it by its speech", () => {
    const { boundaries } = detect(chunksAt([...hold(ROOM, 1), ...hold(SPEECH, 2), ...hold(ROOM, 3)]));

    expect(boundaries.map(({ at }) => seconds(at))).toEqual([3.7]);
    expect(boundaries.map(({ phrase }) => [seconds(phrase.startFrame), seconds(phrase.endFrame)])).toEqual([[1, 3]]);
  });

  it("does not split at a pause shorter than 700 ms", () => {
    const { boundaries, last } = detect(chunksAt([...hold(SPEECH, 2), ...hold(ROOM, 0.6), ...hold(SPEECH, 1)]));

    expect(boundaries).toEqual([]);
    expect(last).toEqual({ startFrame: 0, endFrame: 3.6 * 48_000 });
  });

  it("waits for a full second before ending a very short phrase", () => {
    const { boundaries } = detect(chunksAt([...hold(SPEECH, 0.1), ...hold(ROOM, 2)]));
    expect(boundaries.map(({ at }) => seconds(at))).toEqual([1]);
  });

  it("forces a boundary after 12 s without a long enough pause and carries on at the next chunk", () => {
    const { boundaries, last } = detect(chunksAt(talk(15)));

    expect(boundaries.map(({ at }) => seconds(at))).toEqual([12]);
    expect(last).toEqual({ startFrame: 12 * 48_000, endFrame: 14.9 * 48_000 });
  });

  it("leaves no speech outside a phrase and never overlaps two phrases", () => {
    const levels = [0.3, 1.4, 13, 0.1, 5.2].flatMap((length, index) => [...talk(length), ...hold(ROOM, 0.5 + index / 5)]);
    const { results, boundaries, last } = detect(chunksAt(levels));
    const phrases = [...boundaries.map(({ phrase }) => phrase), ...(last === null ? [] : [last])];
    const spoken = results.filter(({ speech }) => speech).map(({ chunk }) => chunk);

    expect(spoken).toHaveLength(levels.filter((level) => level === SPEECH).length);
    for (const chunk of spoken) {
      expect(phrases.filter(({ startFrame, endFrame }) => startFrame <= chunk.startFrame && chunk.endFrame <= endFrame)).toHaveLength(1);
    }
  });

  it("adapts to steady room noise and still hears speech above it", () => {
    const noise = hold(-45, 20);
    const { results } = detect(chunksAt([...noise, ...hold(SPEECH, 1)]));

    expect(results.slice(30, noise.length).some(({ speech }) => speech)).toBe(false);
    expect(results.slice(noise.length).every(({ speech }) => speech)).toBe(true);
  });

  it("finds no phrase in silence and one per burst in the tone fixture", () => {
    const silence = detect(runWorklet(repeat(readFixture("silence"), 20), FIXTURE_RATE));
    const tones = detect(runWorklet(repeat(readFixture("tone-bursts"), 3), FIXTURE_RATE));

    expect(silence).toMatchObject({ boundaries: [], last: null });
    expect(tones.boundaries.map(({ phrase }) => Math.round(phrase.startFrame / FIXTURE_RATE))).toEqual([0, 3, 6]);
  });
});
