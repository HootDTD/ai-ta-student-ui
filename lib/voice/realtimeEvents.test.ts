import { describe, expect, it } from "vitest";
import { parseRealtimeEvent } from "./realtimeEvents";

const DELTA = "conversation.item.input_audio_transcription.delta";

describe("parseRealtimeEvent", () => {
  it("keeps the fields the transcriber uses", () => {
    const message = JSON.stringify({ type: DELTA, event_id: "e1", item_id: "i1", content_index: 0, delta: "so " });
    expect(parseRealtimeEvent(message)).toEqual({ type: DELTA, item_id: "i1", delta: "so " });
  });

  it("ignores an event type it does not know", () => {
    expect(parseRealtimeEvent(JSON.stringify({ type: "rate_limits.updated", rate_limits: [] }))).toBeNull();
  });

  it.each([
    ["a known type without its fields", JSON.stringify({ type: DELTA, item_id: "i1" })],
    ["text that is not JSON", "<html>"],
    ["a binary message", new ArrayBuffer(4)],
  ])("reports %s as malformed", (_name, message) => {
    expect(parseRealtimeEvent(message)).toEqual({ type: "malformed" });
  });
});
