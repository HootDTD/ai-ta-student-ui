import { describe, expect, it } from "vitest";
import { chunksAt, hold } from "./tests/chunks";
import { FIXTURE_RATE, readFixture, repeat, runWorklet } from "./tests/worklet";
import { createPhraseDetector } from "./phraseDetector";
import { createSignalState } from "./signalState";

const ROOM = -65;
const SPEECH = -25;

const signals = (chunks: ReturnType<typeof chunksAt>) => {
  const detector = createPhraseDetector();
  const signal = createSignalState();
  return chunks.map((chunk) => signal.push(chunk, detector.push(chunk).speech));
};

const changes = (chunks: ReturnType<typeof chunksAt>) =>
  signals(chunks).flatMap((signal, index, all) => (signal === all[index - 1] ? [] : [[(index + 1) / 10, signal]]));

const fixture = (name: string, times: number) => runWorklet(repeat(readFixture(name), times), FIXTURE_RATE);

describe("signal state", () => {
  it("never calls pure silence quiet, and names it a silent microphone after 2 s (V-4)", () => {
    expect(changes(fixture("silence", 30))).toEqual([[0.1, "listening"], [2, "no_input"]]);
  });

  it("calls low speech-band energy quiet once it has lasted 4 s (V-4)", () => {
    expect(changes(fixture("quiet-speech", 5))).toEqual([[0.1, "listening"], [4, "quiet"]]);
  });

  it("keeps listening through clear speech with pauses", () => {
    expect(changes(fixture("tone-bursts", 5))).toEqual([[0.1, "listening"]]);
  });

  it("leaves quiet as soon as the level recovers", () => {
    const quietTalk = Array.from({ length: 5 }, () => [...hold(-52, 0.8), ...hold(ROOM, 0.2)]).flat();
    expect(changes(chunksAt([...quietTalk, ...hold(SPEECH, 1)]))).toEqual([
      [0.1, "listening"], [4, "quiet"], [5.1, "listening"],
    ]);
  });

  it.each([-65, -58, -52, -46, -40, -30])("never calls steady room noise at %i dB quiet (V-4)", (decibels) => {
    expect(signals(chunksAt(hold(decibels, 60)))).not.toContain("quiet");
  });

  it("reports a long silence at 8 s, warns at 1:30 and pauses at 2:00 (V-17)", () => {
    expect(changes(chunksAt([...hold(SPEECH, 1), ...hold(ROOM, 121)]))).toEqual([
      [0.1, "listening"], [9, "long_silence"], [91, "inactivity_warning"], [121, "inactive"],
    ]);
  });

  it("starts the inactivity count again when the student speaks (V-17)", () => {
    const levels = [...hold(ROOM, 100), ...hold(SPEECH, 1), ...hold(ROOM, 89)];
    expect(signals(chunksAt(levels)).at(-1)).toBe("long_silence");
  });
});
