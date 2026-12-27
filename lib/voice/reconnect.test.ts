import { describe, expect, it } from "vitest";
import { SocketDouble } from "./tests/socketDouble";
import { answerWith, serveTokens, settle, withSpeechServer } from "./tests/speechServer";
import { FIRST, SECOND, setup, setupConnected, setupSecondPhraseFirst, setupWithFinalPhrase } from "./tests/transcriber";

withSpeechServer();

describe("reconnecting", () => {
  it("resends everything after the last completed phrase, on a new token", async () => {
    const { transcriber, phrases, captions, socket } = await setupWithFinalPhrase();
    transcriber.push("c", SECOND);
    socket.commit("i2");
    socket.delta("i2", "slides");
    transcriber.push("d", null);
    socket.drop();
    expect(transcriber.isReconnecting()).toBe(true);
    transcriber.push("e", null);
    await settle(1_000);

    const next = SocketDouble.latest();
    next.ready();
    expect(transcriber.isReconnecting()).toBe(false);
    expect(next.log()).toEqual(["c", "commit", "d", "e"]);
    expect(fetch).toHaveBeenCalledTimes(2);

    next.commit("j1");
    next.delta("j1", "slides");
    expect(captions.at(-1)).toBe("slides");
    next.complete("j1", "slides down");
    expect(phrases.map(({ text }) => text)).toEqual(["So this block", "slides down"]);
  });

  it("does not resend a phrase that completed out of order", async () => {
    const { phrases, socket } = await setupSecondPhraseFirst();
    socket.drop();
    await settle(1_000);
    const next = SocketDouble.latest();
    next.ready();
    next.transcribe("j1", "So this block");

    expect(next.log()).toEqual(["a", "b", "commit"]);
    expect(phrases.map(({ text }) => text)).toEqual(["So this block", "slides down"]);
  });

  it.each([
    ["an error event", { type: "error", error: { type: "server_error" } }],
    ["a failed phrase", { type: "conversation.item.input_audio_transcription.failed", item_id: "i1" }],
    ["a malformed event", { type: "input_audio_buffer.committed" }],
  ])("replaces the connection after %s", async (_name, event) => {
    const { transcriber, socket } = await setupConnected();
    transcriber.push("b", FIRST);
    socket.receive(event);
    await settle(1_000);

    expect(socket.closed).toBe(true);
    SocketDouble.latest().ready();
    expect(SocketDouble.latest().log()).toEqual(["a", "b", "commit"]);
  });

  it("gives up after four more attempts and keeps the audio for a later one", async () => {
    answerWith(new TypeError("Failed to fetch"));
    const { transcriber, onFailed } = setup();
    transcriber.push("a", FIRST);
    await settle(14_900);
    expect(onFailed).not.toHaveBeenCalled();
    await settle(100);
    expect(onFailed).toHaveBeenCalledExactlyOnceWith("connection_lost");
    expect(transcriber.waitingChunks()).toBe(1);

    serveTokens();
    transcriber.push("b", null);
    await settle();
    SocketDouble.latest().ready();
    expect(SocketDouble.latest().log()).toEqual(["a", "commit", "b"]);
  });

  it("counts attempts again after each final phrase", async () => {
    const { transcriber, onFailed } = await setupConnected();
    for (let phrase = 0; phrase < 6; phrase += 1) {
      transcriber.push("b", FIRST);
      SocketDouble.latest().transcribe(`i${phrase}`, "So this block");
      SocketDouble.latest().drop();
      transcriber.push("c", null);
      await settle(1_000);
      SocketDouble.latest().ready();
    }
    expect(SocketDouble.opened).toHaveLength(7);
    expect(onFailed).not.toHaveBeenCalled();
  });

  it("leaves a dropped connection closed until there is something to send", async () => {
    const { transcriber, socket } = await setupConnected();
    socket.drop();
    await settle(60_000);
    expect(SocketDouble.opened).toHaveLength(1);

    transcriber.push("b", null);
    await settle(1_000);
    expect(SocketDouble.opened).toHaveLength(2);
  });
});
