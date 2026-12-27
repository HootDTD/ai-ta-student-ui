import { describe, expect, it } from "vitest";
import { eventStream, follow, HINT, pass, withLiveServer } from "./tests/live";

withLiveServer();

describe("a failure (T-3)", () => {
  it.each([
    ["a refusal", async () => new Response("", { status: 404 })],
    ["a server error", async () => new Response("", { status: 503 })],
    ["an error event", async () => eventStream("error", { seq: 1, code: "observation_failed" })],
    ["a malformed event", async () => eventStream("reaction", { seq: 1 })],
    ["a stream that ends early", async () => new Response("")],
    ["a lost connection", async () => { throw new TypeError("Failed to fetch"); }],
  ])("on %s stops following and stays stopped", async (_, fail) => {
    const live = follow();
    live.answer.mockImplementation(fail);
    await pass(4);
    expect(live.read()).toMatchObject({ presence: "off", failed: true });
    live.draw("b");
    await pass(30);
    expect(live.requests()).toHaveLength(1);
  });

  it("takes an open hint away", async () => {
    const live = follow();
    live.replyWith(HINT);
    live.session.ask();
    await pass(1);
    live.answer.mockResolvedValueOnce(new Response("", { status: 503 }));
    live.session.ask();
    await pass(0);
    expect(live.read()).toEqual({ presence: "off", failed: true, remark: null });
  });

  it("includes no answer within 20 s", async () => {
    const live = follow();
    live.answer.mockImplementation((_request, signal) => new Promise((_resolve, reject) => {
      signal.addEventListener("abort", () => reject(signal.reason));
    }));
    live.session.ask();
    await pass(19.9);
    expect(live.read()).toMatchObject({ presence: "thinking", failed: false });
    await pass(0.1);
    expect(live.read()).toMatchObject({ presence: "off", failed: true });
  });

  it("is forgotten when the student starts again", async () => {
    const live = follow();
    live.answer.mockResolvedValueOnce(new Response("", { status: 503 }));
    await pass(4);
    live.session.toggle();
    await pass(10);
    expect(live.read()).toMatchObject({ presence: "following", failed: false });
    expect(live.requests()).toHaveLength(2);
  });
});

it("asks at most 60 times in a turn, then stops (L-10)", async () => {
  const live = follow();
  for (let count = 0; count < 60; count += 1) {
    live.draw(`shape-${count}`);
    await pass(6);
  }
  expect(live.requests()).toHaveLength(60);
  expect(live.read().presence).toBe("following");
  live.draw("last");
  await pass(6);
  expect(live.requests()).toHaveLength(60);
  expect(live.read()).toMatchObject({ presence: "off", failed: true });
});
