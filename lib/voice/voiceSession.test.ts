import { describe, expect, it, vi } from "vitest";
import { hold } from "./tests/chunks";
import { SocketDouble } from "./tests/socketDouble";
import { answerWith, settle } from "./tests/speechServer";
import {
  latestMicrophone, record, ROOM, setup, setupListening, SPEECH, withVoiceDoubles,
} from "./tests/voiceSession";
import { openCapture } from "./capture";

withVoiceDoubles();

describe("starting", () => {
  it("says Listening only once audio has arrived, before the connection is ready (V-2)", async () => {
    const { session, state } = setup();
    const started = session.start();
    expect(state()).toEqual({ name: "requesting" });
    await started;
    expect(state()).toEqual({ name: "connecting" });

    record([SPEECH]);
    expect(state()).toEqual({ name: "listening", signal: "listening", lastMinute: false });
    expect(SocketDouble.opened).toHaveLength(0);
  });

  it("names the reason when there is no microphone", async () => {
    vi.mocked(openCapture).mockResolvedValue({ ok: false, reason: "blocked" });
    const { session, state } = setup();
    await session.start();
    expect(state()).toEqual({ name: "failed", failure: "blocked" });
  });

  it("can be cancelled while permission is pending", async () => {
    vi.mocked(openCapture).mockImplementation((_listeners, signal) =>
      new Promise((resolve) => signal.addEventListener("abort", () => resolve({ ok: false, reason: "stopped" }))));
    const { session, state } = setup();
    const started = session.start();
    await session.stop();
    await started;
    expect(state()).toEqual({ name: "idle" });
    expect(fetch).not.toHaveBeenCalled();
  });

  it.each([[429, "busy"], [503, "unavailable"]])("releases the microphone when the token answer is %i", async (status, failure) => {
    const { session, state } = setup();
    answerWith({ status });
    await session.start();
    record([SPEECH]);
    await settle();
    expect(state()).toEqual({ name: "failed", failure });
    expect(latestMicrophone().signal.aborted).toBe(true);
  });
});

describe("phrases", () => {
  it("are timed on the turn's clock by the speech in them (TL-4)", async () => {
    const { session, spoken } = setup();
    await session.start();
    record([...hold(ROOM, 1), ...hold(SPEECH, 2), ...hold(ROOM, 1)]);
    await settle();
    SocketDouble.latest().ready();
    SocketDouble.latest().transcribe("i1", "So this block");
    expect(spoken).toMatchObject([{ t0: 1_000, t1: 3_000, text: "So this block" }]);
  });
});

describe("pausing", () => {
  it("does nothing while permission is pending", async () => {
    const { session, state } = setup();
    const started = session.start();
    session.pause();
    expect(state()).toEqual({ name: "requesting" });
    await started;
  });

  it("says that words are outstanding until the last phrase is final (C-3)", async () => {
    const { session } = await setupListening();
    expect(session.progress.read().outstanding).toBe(false);
    session.pause();
    expect(session.progress.read().outstanding).toBe(true);
    SocketDouble.latest().transcribe("i1", "So this block");
    expect(session.progress.read().outstanding).toBe(false);
  });

  it("says that the student is speaking until 700 ms of quiet, or a pause (L-3)", async () => {
    const { session } = await setupListening();
    const isSpeaking = () => session.progress.read().speaking;
    expect(isSpeaking()).toBe(true);
    record(hold(ROOM, 0.6));
    expect(isSpeaking()).toBe(true);
    record([ROOM]);
    expect(isSpeaking()).toBe(false);
    record([SPEECH]);
    expect(isSpeaking()).toBe(true);
    session.pause();
    expect(isSpeaking()).toBe(false);
  });

  it("keeps one token and one microphone through ten pauses within a minute (V-7)", async () => {
    const { session, state } = await setupListening();
    for (let cycle = 0; cycle < 10; cycle += 1) {
      session.pause();
      expect(state()).toEqual({ name: "paused", reason: "student" });
      await settle(5_000);
      await session.start();
      record([SPEECH]);
      expect(state()).toMatchObject({ name: "listening" });
    }
    expect(fetch).toHaveBeenCalledOnce();
    expect(openCapture).toHaveBeenCalledOnce();
    expect(latestMicrophone().setPaused.mock.calls.slice(0, 2)).toEqual([[true], [false]]);
  });

  it("releases the microphone and the connection after 60 s, and asks for both again (V-7)", async () => {
    const { session, state } = await setupListening();
    session.pause();
    SocketDouble.latest().transcribe("i1", "So this block");
    await settle(59_900);
    expect(latestMicrophone().signal.aborted).toBe(false);
    expect(SocketDouble.latest().closed).toBe(false);
    await settle(100);
    expect(latestMicrophone().signal.aborted).toBe(true);
    expect(SocketDouble.latest().closed).toBe(true);
    expect(state()).toEqual({ name: "paused", reason: "student" });

    const resumed = session.start();
    expect(state()).toEqual({ name: "requesting" });
    await resumed;
    record([SPEECH]);
    await settle();
    expect(openCapture).toHaveBeenCalledTimes(2);
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("releases the microphone at once when the tab is hidden or the system takes it (V-6)", async () => {
    const { session, state, phrases } = await setupListening();
    session.hide();
    expect(state()).toEqual({ name: "paused", reason: "hidden" });
    expect(latestMicrophone().signal.aborted).toBe(true);
    SocketDouble.latest().transcribe("i1", "So this block");
    expect(phrases).toEqual(["So this block"]);

    await session.start();
    record([ROOM]);
    latestMicrophone().listeners.onInterrupted("muted");
    expect(state()).toEqual({ name: "paused", reason: "muted" });
    expect(latestMicrophone().signal.aborted).toBe(true);

    await session.start();
    record([ROOM]);
    await session.stop();
    expect(state()).toEqual({ name: "idle" });
  });

  it("pauses after two minutes without speech and sends nothing to transcribe for them (V-17)", async () => {
    const { session, state } = await setupListening();
    session.pause();
    SocketDouble.latest().transcribe("i1", "So this block");
    await session.start();
    record(hold(ROOM, 90));
    expect(state()).toMatchObject({ signal: "inactivity_warning" });
    record(hold(ROOM, 30));
    expect(state()).toEqual({ name: "paused", reason: "inactive" });
    expect(latestMicrophone().signal.aborted).toBe(true);
    expect(SocketDouble.latest().log().filter((entry) => entry === "commit")).toHaveLength(1);
  });
});
