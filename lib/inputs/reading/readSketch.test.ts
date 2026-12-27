import { afterEach, describe, expect, it, vi } from "vitest";
import type { Work } from "@/lib/inputs/contract";
import { requestSketchReading } from "./readSketch";

const WORK: Work = {
  sketch: { data_url: "data:image/png;base64,AAAA", width: 10, height: 10 },
  speech: [],
  ink: [],
  confirmed_reading: null,
};
const READING = { summary: "You wrote one line.", lines: [{ text: "x = 2", confidence: "high" }], diagram: [], conflicts: [] };

const answer = (status: number, body: unknown) =>
  vi.stubGlobal("fetch", vi.fn(async () => new Response(typeof body === "string" ? body : JSON.stringify(body), { status })));

const request = (signal = new AbortController().signal) => requestSketchReading(101, WORK, signal);

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("requestSketchReading", () => {
  it("sends the course and the work, and returns the reading", async () => {
    answer(200, READING);

    expect(await request()).toEqual({ ok: true, reading: READING });
    expect(fetch).toHaveBeenCalledWith("/api/work/read", expect.objectContaining({
      method: "POST",
      body: JSON.stringify({ search_space_id: 101, work: WORK }),
    }));
  });

  it("tells an unreadable sketch from a failed call", async () => {
    answer(422, { detail: "sketch_unreadable" });
    expect(await request()).toEqual({ ok: false, reason: "unreadable" });

    answer(422, { detail: [{ type: "sketch_required" }] });
    expect(await request()).toEqual({ ok: false, reason: "failed" });
  });

  it.each([
    [401, "failed"],
    [403, "failed"],
    [413, "failed"],
    [429, "busy"],
    [502, "failed"],
  ])("maps status %i to %s", async (status, reason) => {
    answer(status, { detail: "x" });
    expect(await request()).toEqual({ ok: false, reason });
  });

  it.each(["<html>", "{}"])("treats a 200 with the body %s as failed", async (body) => {
    answer(200, body);
    expect(await request()).toEqual({ ok: false, reason: "failed" });
  });

  it("reports a request that never reached the server as failed", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => { throw new TypeError("Failed to fetch"); }));
    expect(await request()).toEqual({ ok: false, reason: "failed" });
  });

  it("reports a request the student abandoned as cancelled", async () => {
    const controller = new AbortController();
    controller.abort();
    vi.stubGlobal("fetch", vi.fn(async () => { throw new DOMException("Aborted", "AbortError"); }));
    expect(await request(controller.signal)).toEqual({ ok: false, reason: "cancelled" });
  });
});
