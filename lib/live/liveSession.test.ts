import { describe, expect, it } from "vitest";
import { ACKNOWLEDGEMENT, eventStream, follow, HINT, pass, setup, withLiveServer } from "./tests/live";

withLiveServer();

const pending = ({ answer }: ReturnType<typeof setup>) => {
  const { promise, resolve } = Promise.withResolvers<Response>();
  answer.mockImplementationOnce((_request, signal) => {
    signal.addEventListener("abort", () => resolve(Response.error()));
    return promise;
  });
  return (seq: number, reply = HINT) => resolve(eventStream("reaction", { seq, ...reply }));
};

describe("following", () => {
  it("asks nothing until the student has started it", async () => {
    const { draw, requests } = setup();
    draw("a");
    await pass(30);
    expect(requests()).toEqual([]);
  });

  it("asks once per boundary, with the picture and the earlier remarks, never on time alone (L-4)", async () => {
    const live = follow();
    live.replyWith(ACKNOWLEDGEMENT, "quiet");
    await pass(2.9);
    expect(live.requests()).toEqual([]);
    await pass(30);
    expect(live.requests()).toMatchObject([
      { search_space_id: 102, seq: 1, asked: false, impasse: false, recent_reactions: [], work: { sketch: { width: 8 }, ink: [{ id: "a" }] } },
    ]);
    live.say("water enters here");
    await pass(1);
    expect(live.requests()[1]).toMatchObject({ seq: 2, recent_reactions: ["You drew an arrow."], work: { speech: [{ text: "water enters here" }] } });
  });

  it("follows speech without a board (L-1)", async () => {
    const live = setup();
    live.session.toggle();
    live.say("water enters here");
    await pass(3.5);
    expect(live.requests()).toMatchObject([{ work: { sketch: null, ink: [] } }]);
  });

  it("says Following throughout, and Replying for 2 s after a remark (L-2)", async () => {
    const live = follow();
    const reply = pending(live);
    await pass(5);
    expect(live.read()).toMatchObject({ presence: "following", remark: null });
    reply(1, ACKNOWLEDGEMENT);
    await pass(0);
    expect(live.read()).toMatchObject({ presence: "replying", remark: { text: "You drew an arrow." } });
    await pass(2);
    expect(live.read()).toMatchObject({ presence: "following", remark: { text: "You drew an arrow." } });
  });

  it("stops with the turn, which starts with no remarks (L-1)", async () => {
    const live = follow();
    live.replyWith(HINT);
    await pass(4);
    live.session.reset();
    expect(live.read()).toEqual({ presence: "off", failed: false, remark: null });
    live.draw("b");
    await pass(30);
    expect(live.requests()).toHaveLength(1);
    live.session.toggle();
    await pass(4);
    expect(live.requests()[1]).toMatchObject({ recent_reactions: [] });
  });
});

describe("a student who is active", () => {
  it("is never asked about, and restarts the 3 s (L-3, L-4)", async () => {
    const live = follow();
    live.session.setActive("drawing", true);
    live.session.setActive("speaking", true);
    await pass(10);
    live.session.setActive("drawing", false);
    await pass(10);
    live.session.setActive("speaking", false);
    await pass(2.5);
    expect(live.requests()).toEqual([]);
    await pass(1);
    expect(live.requests()).toHaveLength(1);
  });

  it("cancels a reply on its way, which is asked for again at the next boundary (L-9)", async () => {
    const live = follow();
    const reply = pending(live);
    await pass(4);
    live.session.setActive("drawing", true);
    expect(live.answer.mock.lastCall?.[1].aborted).toBe(true);
    reply(1);
    await pass(1);
    expect(live.read()).toMatchObject({ presence: "following", remark: null });
    live.session.setActive("drawing", false);
    await pass(4);
    expect(live.requests()).toHaveLength(2);
  });
});

describe("Ask Hoot (L-6)", () => {
  it("asks at once and says Thinking until the reply is there", async () => {
    const live = follow();
    const reply = pending(live);
    live.session.ask();
    await pass(0);
    expect(live.requests()).toMatchObject([{ asked: true, impasse: false }]);
    expect(live.read().presence).toBe("thinking");
    reply(1);
    await pass(0);
    expect(live.read()).toMatchObject({ presence: "replying", remark: { kind: "hint" } });
  });

  it("replaces a request on its way and drops its late reply (L-4)", async () => {
    const live = follow();
    const late = pending(live);
    await pass(4);
    live.replyWith(HINT);
    live.session.ask();
    late(1, ACKNOWLEDGEMENT);
    await pass(0);
    expect(live.answer.mock.calls[0]?.[1].aborted).toBe(true);
    expect(live.read().remark?.seq).toBe(2);
  });

  it("asked while the student speaks, keeps the reply until they pause (L-3)", async () => {
    const live = follow();
    live.replyWith(HINT);
    live.session.setActive("speaking", true);
    live.session.ask();
    await pass(5);
    expect(live.read()).toMatchObject({ presence: "thinking", remark: null });
    live.session.setActive("speaking", false);
    expect(live.read()).toMatchObject({ presence: "replying", remark: { kind: "hint" } });
  });
});

describe("an open hint (L-5)", () => {
  it("is left alone until the student dismisses it", async () => {
    const live = follow();
    live.replyWith(HINT, "quiet");
    live.session.ask();
    await pass(10);
    live.draw("b");
    await pass(30);
    expect(live.requests()).toHaveLength(1);
    live.session.dismiss();
    expect(live.read().remark).toBeNull();
    await pass(1);
    expect(live.requests()).toHaveLength(2);
  });
});
