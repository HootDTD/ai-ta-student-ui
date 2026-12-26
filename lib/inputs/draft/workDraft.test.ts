import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Render, Sketch } from "@/lib/inputs/contract";
import { now } from "@/lib/inputs/timeline";
import { add, rect } from "@/lib/inputs/timeline/tests/shapes";
import { toSpeech } from "./speech";
import { createStorage } from "./tests/storage";
import { EMPTY_TURN, createWorkDraft } from "./workDraft";

const render: Render = { blob: new Blob([]), width: 1, height: 1 };
const events = [add(900, rect("k1"))];
const sketch: Sketch = { events, side: "light", model: render, display: render, thumbnail: render };

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

it("comes back after a reload as a drawing that is not attached, with its text and its clock (C-10, TL-7)", () => {
  const storage = createStorage(5_000);
  const draft = createWorkDraft();
  draft.keepIn(storage);
  draft.text.current = "Why?";
  draft.setBoard({ sketch, boardEvents: events });
  draft.flush();

  const reloaded = createWorkDraft();
  reloaded.keepIn(storage);
  expect(reloaded.text.current).toBe("Why?");
  expect(reloaded.read()).toMatchObject({ sketch: null, boardEvents: events });
  expect(now(reloaded.openClock())).toBeGreaterThanOrEqual(900);
});

it("has one clock until it is cleared, and then leaves nothing behind", () => {
  const storage = createStorage(5_000);
  const draft = createWorkDraft();
  draft.keepIn(storage);
  const clock = draft.openClock();
  draft.setBoard({ boardEvents: events });
  expect(draft.openClock()).toBe(clock);
  draft.flush();

  draft.text.current = "Why?";
  draft.clear();
  expect([draft.text.current, draft.read().boardEvents, storage.length]).toEqual(["", [], 0]);
  expect(draft.openClock()).not.toBe(clock);
});

it("takes back a turn that was not answered, and says why until its sketch changes (C-6)", () => {
  const draft = createWorkDraft();
  const returned = { text: "Message not sent.", canResend: true };
  draft.load({ ...EMPTY_TURN, text: "Why?", sketch, boardEvents: events }, returned);
  expect([draft.text.current, draft.read()]).toMatchObject(["Why?", { sketch, boardEvents: events, returned }]);
  draft.setBoard({ boardEvents: [] });
  expect(draft.read().returned).toBeNull();
});

it.each<[string, (draft: ReturnType<typeof createWorkDraft>) => void]>([
  ["text", (draft) => { draft.text.current = "Next"; }],
  ["ink", (draft) => draft.setBoard({ boardEvents: events })],
  ["a board that was opened", (draft) => { draft.openClock(); }],
])("is begun with %s, and no longer once it is cleared", (_, begin) => {
  const draft = createWorkDraft();
  expect(draft.isBegun()).toBe(false);
  begin(draft);
  expect(draft.isBegun()).toBe(true);
  draft.clear();
  expect(draft.isBegun()).toBe(false);
});

it("undoes a removal, but not once the turn is sent", () => {
  const draft = createWorkDraft();
  draft.setBoard({ sketch, boardEvents: events });
  draft.remove();
  expect(draft.read()).toMatchObject({ sketch: null, boardEvents: [] });
  draft.undoRemoval();
  expect(draft.read()).toMatchObject({ sketch, boardEvents: events, removed: null });

  draft.remove();
  draft.clear();
  draft.undoRemoval();
  expect(draft.read()).toMatchObject({ sketch: null, boardEvents: [] });
});

it("tells its subscribers when the tab has no room for it", () => {
  const draft = createWorkDraft();
  draft.keepIn(createStorage(10));
  const listener = vi.fn();
  draft.subscribe(listener);
  draft.setBoard({ boardEvents: events });
  draft.flush();
  expect(listener).toHaveBeenCalledTimes(2);
  expect(draft.read().tooLargeToStore).toBe(true);
});

describe("spoken phrases", () => {
  const enters = { id: "s1", t0: 1_000, t1: 2_000, text: "water enters" };

  it("follow the text the composer mirrors, and give the caret its place (V-11, V-13)", () => {
    const draft = createWorkDraft();
    draft.text.current = "Look then";
    draft.startSpeech(4);
    expect(draft.addPhrase(enters)(9)).toBe(22);
    expect(draft.text.current).toBe("Look water enters then");
    draft.text.current = "Look air enters then";
    expect(toSpeech(draft.turn())).toEqual([{ ...enters, text: "air enters" }]);
    draft.text.current = "Look then";
    expect(toSpeech(draft.turn())).toEqual([]);
  });

  it("can be taken back in one step, until the student types (V-19)", () => {
    const draft = createWorkDraft();
    draft.addPhrase(enters);
    expect(draft.undoLastPhrase()?.(12)).toBe(0);
    expect(draft.turn()).toEqual(EMPTY_TURN);
    draft.addPhrase(enters);
    draft.text.current = "water enters?";
    expect(draft.undoLastPhrase()).toBeNull();
  });

  it("come back after a reload with their times, and the clock goes on after them (C-10, TL-7)", () => {
    const storage = createStorage(5_000);
    const draft = createWorkDraft();
    draft.keepIn(storage);
    draft.addPhrase(enters);
    draft.flush();
    const reloaded = createWorkDraft();
    reloaded.keepIn(storage);
    expect(reloaded.turn()).toEqual(draft.turn());
    expect(now(reloaded.openClock())).toBeGreaterThanOrEqual(2_000);
  });

  it("belong to the draft they were said in: its replacement is announced first", () => {
    const draft = createWorkDraft();
    draft.addPhrase(enters);
    const seen: string[] = [];
    const unsubscribe = draft.onReplaced(() => seen.push(draft.text.current));
    draft.clear();
    unsubscribe();
    draft.clear();
    expect(seen).toEqual(["water enters"]);
  });

  it("take the reason of a returned turn with them when they are deleted", () => {
    const draft = createWorkDraft();
    draft.addPhrase(enters);
    draft.load(draft.turn(), { text: "Message not sent.", canResend: true });
    draft.text.current = "water enters here";
    expect(draft.read().returned).not.toBeNull();
    draft.text.current = "";
    expect(draft.read().returned).toBeNull();
  });
});
