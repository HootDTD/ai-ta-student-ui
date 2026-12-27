import { describe, expect, it, vi } from "vitest";
import { hold } from "./tests/chunks";
import { SocketDouble } from "./tests/socketDouble";
import { answerWith, serveTokens, settle } from "./tests/speechServer";
import {
  latestMicrophone, record, ROOM, setup, setupListening, setupWithFinalPhrase, SPEECH, withVoiceDoubles,
} from "./tests/voiceSession";
import { openCapture } from "./capture";

withVoiceDoubles();

const talk = (seconds: number) => hold(SPEECH, seconds).map((level, index) => (index % 10 === 9 ? ROOM : level));

describe("stopping", () => {
  it("releases the microphone at once and waits for the last phrase (V-7, V-14)", async () => {
    const { session, state, phrases } = await setupListening();
    const stopped = session.stop();
    const sent = session.stop();
    expect(state()).toEqual({ name: "finalising" });
    expect(latestMicrophone().signal.aborted).toBe(true);

    SocketDouble.latest().transcribe("i1", "So this block");
    expect(await Promise.all([stopped, sent])).toEqual(["complete", "complete"]);
    expect(state()).toEqual({ name: "idle" });
    expect(phrases).toEqual(["So this block"]);
  });

  it("says so when the last words did not arrive in 4 s (V-14)", async () => {
    const { session, state } = await setupListening();
    const stopped = session.stop();
    await settle(4_000);
    expect(await stopped).toBe("incomplete");
    expect(state()).toEqual({ name: "failed", failure: "incomplete" });
  });

  it("reports that nothing was heard after a recording without speech", async () => {
    const { session, state } = setup();
    await session.start();
    record(hold(ROOM, 5));
    expect(await session.stop()).toBe("complete");
    expect(state()).toEqual({ name: "failed", failure: "no_speech" });
  });

  it("drops what is still outstanding when the turn is reset", async () => {
    const { session, state, phrases } = await setupListening();
    const stopped = session.stop();
    session.reset();
    await stopped;
    await settle(4_000);

    expect(state()).toEqual({ name: "idle" });
    expect(session.progress.read()).toEqual({ seconds: 0, caption: "", outstanding: false, speaking: false });
    expect(phrases).toEqual([]);
    expect(SocketDouble.latest().closed).toBe(true);
  });
});

describe("the ten minute limit (V-5)", () => {
  it("counts listening across restarts of a turn, warns at 9:00 and stops at 10:00", async () => {
    const { session, state } = await setupListening();
    record(talk(299));
    const stopped = session.stop();
    await settle(4_000);
    await stopped;

    await session.start();
    record(talk(239.9));
    expect(state()).toMatchObject({ name: "listening", lastMinute: false });
    record([SPEECH]);
    expect(state()).toMatchObject({ name: "listening", lastMinute: true });
    record(talk(60));
    expect(latestMicrophone().signal.aborted).toBe(true);
    expect(session.progress.read().seconds).toBe(600);
  });

  it("keeps the words, refuses to start again and allows it after a reset", async () => {
    const { session, state, phrases } = await setupWithFinalPhrase();
    for (let minute = 0; minute < 9; minute += 1) record([...hold(ROOM, 59), ...hold(SPEECH, 1)]);
    record(hold(ROOM, 58));
    SocketDouble.latest().log().filter((entry) => entry === "commit").slice(1)
      .forEach((_commit, index) => SocketDouble.latest().transcribe(`later-${index}`, "and"));
    await settle();
    expect(state()).toEqual({ name: "limit_reached" });
    expect(phrases.at(0)).toBe("So this block");

    await session.start();
    expect(state()).toEqual({ name: "limit_reached" });
    expect(openCapture).toHaveBeenCalledOnce();

    session.reset();
    await session.start();
    expect(state()).toEqual({ name: "connecting" });
  });
});

describe("a lost connection", () => {
  it("keeps recording, then says up to when the words are safe, and resumes with the rest", async () => {
    const { session, state, phrases } = await setupWithFinalPhrase();
    answerWith(new TypeError("Failed to fetch"));
    SocketDouble.latest().drop();
    for (const level of talk(15)) {
      record([level]);
      expect(state()).toEqual({ name: "reconnecting" });
      await settle(100);
    }
    expect(state()).toEqual({ name: "failed", failure: "connection_lost", atSecond: 1 });
    expect(latestMicrophone().signal.aborted).toBe(true);

    serveTokens();
    await session.start();
    record([SPEECH]);
    await settle();
    SocketDouble.latest().ready();
    SocketDouble.latest().transcribe("j1", "slides down");
    expect(phrases).toEqual(["So this block", "slides down"]);
  });
});

describe("while listening", () => {
  it("holds the wake lock until the pause (V-18)", async () => {
    const release = vi.fn(async () => undefined);
    const request = vi.fn(async () => ({ release }));
    vi.stubGlobal("navigator", { wakeLock: { request } });
    vi.stubGlobal("document", Object.assign(new EventTarget(), { visibilityState: "visible" }));
    const { session } = await setupListening();
    expect(request).toHaveBeenCalledOnce();
    expect(release).not.toHaveBeenCalled();

    session.pause();
    expect(release).toHaveBeenCalledOnce();
  });

  it("shows the real input level, and none once it stops", async () => {
    const { session } = await setupListening();
    expect(session.level.current).toBeCloseTo(10 ** (SPEECH / 20));
    session.pause();
    expect(session.level.current).toBe(0);
  });
});
