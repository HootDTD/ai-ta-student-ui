import { afterEach, beforeEach, vi } from "vitest";
import { SocketDouble } from "./socketDouble";

type Answer = { status: number; body?: string };

const TOKEN: Answer = { status: 200, body: JSON.stringify({ token: "ek_example", expires_at: 1_766_534_400 }) };

export const answerWith = (answer: Answer | Error) => {
  vi.stubGlobal("fetch", vi.fn<typeof fetch>(async () => {
    if (answer instanceof Error) throw answer;
    return new Response(answer.body ?? "{}", { status: answer.status });
  }));
};

export const serveTokens = () => answerWith(TOKEN);

export const withSpeechServer = () => {
  beforeEach(() => {
    vi.useFakeTimers();
    SocketDouble.opened = [];
    vi.stubGlobal("WebSocket", SocketDouble);
    serveTokens();
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });
};

export const settle = (milliseconds = 0) => vi.advanceTimersByTimeAsync(milliseconds);
