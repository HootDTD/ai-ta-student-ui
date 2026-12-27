import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { add, rect } from "@/lib/inputs/timeline/tests/shapes";
import { type StoredDraft, createDraftWriter, readDraft } from "./draftStore";
import { createStorage } from "./tests/storage";

const KEY = "hoot_work_draft_v1";
const NOTHING: StoredDraft = { text: "", phrases: [], segments: [], boardEvents: [] };
const sketched = (text: string): StoredDraft => ({ ...NOTHING, text, boardEvents: [add(900, rect("k1"))] });

const setUp = (capacity = 5_000) => {
  const storage = createStorage(capacity);
  const onFullChange = vi.fn();
  let draft = NOTHING;
  const writer = createDraftWriter(storage, () => draft, onFullChange);
  const write = (next: StoredDraft) => {
    draft = next;
    writer.schedule();
  };
  return { storage, onFullChange, write, flush: writer.flush };
};

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

describe("draft store (C-10)", () => {
  it("brings back the board and the text that goes with it, under one key", () => {
    const { storage, write, flush } = setUp();
    write(sketched("Why?"));
    flush();
    expect(readDraft(storage)).toEqual(sketched("Why?"));
    expect(storage.setItem.mock.calls).toEqual([[KEY, JSON.stringify(sketched("Why?"))]]);
  });

  it("brings back spoken words with their times, without a drawing", () => {
    const { storage, write, flush } = setUp();
    const spoken: StoredDraft = { ...NOTHING, text: "Why?", phrases: [{ segmentId: "s1", start: 0, end: 4 }], segments: [{ id: "s1", t0: 0, t1: 900 }] };
    write(spoken);
    flush();
    expect(readDraft(storage)).toEqual(spoken);
  });

  it("keeps no draft that was only typed", () => {
    const { storage, write, flush } = setUp();
    write({ ...NOTHING, text: "Why?" });
    flush();
    expect(storage.length).toBe(0);
  });

  it("writes the newest draft at most once a second", () => {
    const { storage, write } = setUp();
    write(sketched("a"));
    vi.advanceTimersByTime(999);
    write(sketched("b"));
    expect(storage.setItem).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1_000);
    expect(storage.setItem).toHaveBeenCalledTimes(1);
    expect(readDraft(storage)?.text).toBe("b");
  });

  it.each(["{", "null", '{"text":"a"}', '{"text":"a","phrases":[],"segments":[],"boardEvents":[{"op":"add"}]}'])("ignores the corrupt value %s", (value) => {
    const { storage } = setUp();
    storage.setItem(KEY, value);
    expect(readDraft(storage)).toBeNull();
  });
});

describe("a draft too large for the tab", () => {
  it("is reported once and not written again until it is cleared", () => {
    const { storage, onFullChange, write, flush } = setUp(400);
    for (const text of ["a", "a".repeat(400), "b"]) {
      write(sketched(text));
      flush();
    }
    expect(onFullChange.mock.calls).toEqual([[true]]);
    expect(readDraft(storage)?.text).toBe("a");

    write(NOTHING);
    flush();
    expect(onFullChange.mock.calls).toEqual([[true], [false]]);
    expect(storage.length).toBe(0);
    write(sketched("next"));
    flush();
    expect(readDraft(storage)?.text).toBe("next");
  });
});
