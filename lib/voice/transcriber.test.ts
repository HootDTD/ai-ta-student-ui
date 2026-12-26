import { describe, expect, it } from "vitest";
import { SocketDouble } from "./tests/socketDouble";
import { answerWith, settle, withSpeechServer } from "./tests/speechServer";
import { FIRST, SECOND, setup, setupConnected, setupSecondPhraseFirst, setupWithFinalPhrase } from "./tests/transcriber";

withSpeechServer();

describe("connecting", () => {
  it("opens the transcription socket with the token as a subprotocol", async () => {
    const { socket } = await setupConnected();
    expect(socket.url).toBe("wss://api.openai.com/v1/realtime?intent=transcription");
    expect(socket.protocols).toEqual(["realtime", "openai-insecure-api-key.ek_example"]);
  });

  it("buffers audio until session.created and flushes it in order (V-2)", async () => {
    const { transcriber } = setup();
    transcriber.push("a", null);
    transcriber.push("b", FIRST);
    await settle();
    transcriber.push("c", null);
    const socket = SocketDouble.latest();
    expect(socket.log()).toEqual([]);

    socket.ready();
    transcriber.push("d", null);
    expect(socket.log()).toEqual(["a", "b", "commit", "c", "d"]);
    expect(fetch).toHaveBeenCalledOnce();
  });

  it.each([[429, "busy"], [503, "unavailable"]])("gives up at once when the token answer is %i", async (status, reason) => {
    answerWith({ status });
    const { transcriber, onFailed } = setup();
    transcriber.push("a", null);
    await settle(60_000);

    expect(onFailed).toHaveBeenCalledExactlyOnceWith(reason);
    expect(fetch).toHaveBeenCalledOnce();
  });

  it("abandons a socket that never becomes ready and tries again", async () => {
    const { transcriber } = setup();
    transcriber.push("a", FIRST);
    await settle(10_000);
    expect(SocketDouble.latest().closed).toBe(true);

    await settle(1_000);
    expect(SocketDouble.opened).toHaveLength(2);
  });
});

describe("phrases", () => {
  it("binds commits to phrases in order and matches completed by item id, delivering in spoken order", async () => {
    const { phrases, captions, socket } = await setupSecondPhraseFirst();
    expect(phrases).toEqual([]);
    expect(captions.at(-1)).toBe("slides down");

    socket.complete("i1", "So this block");
    expect(phrases).toEqual([{ ...FIRST, text: "So this block" }, { ...SECOND, text: "slides down" }]);
    expect(captions.at(-1)).toBe("");
  });

  it("shows the words in progress before their phrase is committed", async () => {
    const { transcriber, captions, socket } = await setupConnected();
    socket.delta("i1", "So this");
    socket.delta("i1", " block");
    expect(captions.at(-1)).toBe("So this block");

    transcriber.push("b", FIRST);
    socket.commit("i1");
    transcriber.push("c", null);
    socket.delta("i2", "slides");
    expect(captions.at(-1)).toBe("So this block slides");
  });

  it("never changes a delivered phrase (V-12)", async () => {
    const { transcriber, phrases, captions, socket } = await setupWithFinalPhrase();
    transcriber.push("c", SECOND);
    socket.complete("i1", "So that block");
    socket.delta("i1", " again");

    expect(phrases).toEqual([{ ...FIRST, text: "So this block" }]);
    expect(captions.at(-1)).toBe("");
  });

  it("delivers nothing for a phrase without words", async () => {
    const { transcriber, phrases, socket } = await setupConnected();
    transcriber.push("b", FIRST);
    socket.transcribe("i1", " ");
    expect(phrases).toEqual([]);
  });
});

describe("finishing", () => {
  it("resolves complete when the last phrase arrives within 4 s (V-14)", async () => {
    const { transcriber, phrases, socket } = await setupConnected();
    transcriber.push("b", FIRST);
    const finished = transcriber.finish();
    await settle(3_900);
    socket.transcribe("i1", "So this block");

    expect(await finished).toBe("complete");
    expect(phrases).toEqual([{ ...FIRST, text: "So this block" }]);
    expect(socket.closed).toBe(true);
  });

  it("resolves incomplete after 4 s, keeps the words heard so far and ignores later ones (V-12, V-14)", async () => {
    const { transcriber, phrases, socket } = await setupConnected();
    transcriber.push("b", FIRST);
    socket.commit("i1");
    socket.delta("i1", "So this bl");
    const finished = transcriber.finish();
    await settle(4_000);

    expect(await finished).toBe("incomplete");
    socket.complete("i1", "So this block");
    expect(phrases).toEqual([{ ...FIRST, text: "So this bl" }]);
  });

  it("does not commit when nothing was said since the last phrase", async () => {
    const { transcriber, socket } = await setupWithFinalPhrase();
    expect(await transcriber.finish()).toBe("complete");
    expect(socket.log()).toEqual(["a", "b", "commit"]);
  });

  it("resolves incomplete as soon as the server refuses a token", async () => {
    answerWith({ status: 503 });
    const { transcriber, onFailed } = setup();
    transcriber.push("a", FIRST);
    const finished = transcriber.finish();
    await settle();
    expect(await finished).toBe("incomplete");
    expect(onFailed).not.toHaveBeenCalled();
  });
});
