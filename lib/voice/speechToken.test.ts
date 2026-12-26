import { afterEach, describe, expect, it, vi } from "vitest";
import { answerWith, serveTokens } from "./tests/speechServer";
import { requestSpeechToken } from "./speechToken";

const request = () => requestSpeechToken(101, new AbortController().signal);

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("requestSpeechToken", () => {
  it("sends the notice version and the course, and returns the token", async () => {
    serveTokens();

    expect(await request()).toEqual({ ok: true, token: "ek_example" });
    expect(fetch).toHaveBeenCalledWith("/api/speech/token", expect.objectContaining({
      method: "POST",
      body: JSON.stringify({ notice: "voice-2", search_space_id: 101 }),
    }));
  });

  it.each([
    [401, "unavailable"],
    [403, "unavailable"],
    [429, "busy"],
    [502, "unavailable"],
    [503, "unavailable"],
  ])("maps status %i to %s", async (status, reason) => {
    answerWith({ status });
    expect(await request()).toEqual({ ok: false, reason });
  });

  it.each(["<html>", "{}"])("treats a 200 with the body %s as unavailable", async (body) => {
    answerWith({ status: 200, body });
    expect(await request()).toEqual({ ok: false, reason: "unavailable" });
  });

  it("reports a request that never reached the server as a lost connection", async () => {
    answerWith(new TypeError("Failed to fetch"));
    expect(await request()).toEqual({ ok: false, reason: "connection_lost" });
  });
});
