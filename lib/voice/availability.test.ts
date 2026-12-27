import { afterEach, describe, expect, it, vi } from "vitest";
import { answerWith } from "./tests/speechServer";
import { isSpeechAvailable } from "./availability";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("isSpeechAvailable", () => {
  it.each([
    ["the server says so", true, { status: 200, body: '{"available":true}' }],
    ["the server says it is off", false, { status: 200, body: '{"available":false}' }],
    ["the server fails", false, { status: 503 }],
    ["the answer is not the contract", false, { status: 200, body: "<html>" }],
    ["the server cannot be reached", false, new TypeError("Failed to fetch")],
  ])("when %s it is %s (V-23)", async (_name, available, answer) => {
    answerWith(answer);
    expect(await isSpeechAvailable()).toBe(available);
  });
});
