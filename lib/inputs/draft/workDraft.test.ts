import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { Render, Sketch } from "@/lib/inputs/contract";
import { now } from "@/lib/inputs/timeline";
import { add, rect } from "@/lib/inputs/timeline/tests/shapes";
import { createStorage } from "./tests/storage";
import { createWorkDraft } from "./workDraft";

const render: Render = { blob: new Blob([]), width: 1, height: 1 };
const events = [add(900, rect("k1"))];
const sketch: Sketch = { events, side: "light", model: render, display: render, thumbnail: render };

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

it("comes back after a reload as a drawing that is not attached, with its text and its clock (C-10, TL-7)", () => {
  const storage = createStorage(5_000);
  const draft = createWorkDraft();
  const { flush } = draft.keepIn(storage);
  draft.text.current = "Why?";
  draft.setBoard({ sketch, boardEvents: events });
  flush();

  const reloaded = createWorkDraft();
  reloaded.keepIn(storage);
  expect(reloaded.text.current).toBe("Why?");
  expect(reloaded.read()).toMatchObject({ sketch: null, boardEvents: events });
  expect(now(reloaded.openClock())).toBeGreaterThanOrEqual(900);
});

it("has one clock until it is cleared, and then leaves nothing behind", () => {
  const storage = createStorage(5_000);
  const draft = createWorkDraft();
  const { flush } = draft.keepIn(storage);
  const clock = draft.openClock();
  draft.setBoard({ boardEvents: events });
  expect(draft.openClock()).toBe(clock);
  flush();

  draft.text.current = "Why?";
  draft.clear();
  expect([draft.text.current, draft.read().boardEvents, storage.length]).toEqual(["", [], 0]);
  expect(draft.openClock()).not.toBe(clock);
});

it("tells its subscribers when the tab has no room for it", () => {
  const draft = createWorkDraft();
  const { flush } = draft.keepIn(createStorage(10));
  const listener = vi.fn();
  draft.subscribe(listener);
  draft.setBoard({ boardEvents: events });
  flush();
  expect(listener).toHaveBeenCalledTimes(2);
  expect(draft.read().tooLargeToStore).toBe(true);
});
