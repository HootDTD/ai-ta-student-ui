import { describe, expect, it } from "vitest";
import { predictedReadings, recordedReadings } from "./pointerReadings";

const reading = (timeStamp: number, pointerId = 7) => ({ pointerId, clientX: timeStamp, clientY: 0, pressure: 0.5, timeStamp, shiftKey: false });

const event = (coalesced: ReturnType<typeof reading>[], predicted: ReturnType<typeof reading>[]) => ({
  ...reading(30),
  getCoalescedEvents: () => coalesced,
  getPredictedEvents: () => predicted,
});

describe("samples of a pointer event (W-24)", () => {
  it("records every coalesced sample with its own time", () => {
    const samples = [reading(10), reading(20), reading(30)];
    expect(recordedReadings(event(samples, []))).toEqual(samples);
  });

  it("uses the event itself where the browser has neither method", () => {
    const bare = reading(30);
    expect(recordedReadings(bare)).toEqual([bare]);
    expect(predictedReadings(bare)).toEqual([]);
  });

  it("uses the event itself when the list is empty or belongs to another pointer", () => {
    const empty = event([], []);
    expect(recordedReadings(empty)).toEqual([empty]);
    const foreign = event([reading(20, 8)], [reading(40, 8)]);
    expect(recordedReadings(foreign)).toEqual([foreign]);
    expect(predictedReadings(foreign)).toEqual([]);
  });

  it("looks at most two predicted samples ahead", () => {
    expect(predictedReadings(event([], [reading(40), reading(50), reading(60)]))).toEqual([reading(40), reading(50)]);
  });
});
