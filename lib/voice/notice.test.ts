import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { acceptNotice, forgetNotice, isNoticeAccepted, subscribeToNotice } from "./notice";

class MemoryStorage extends Map<string, string> {
  getItem = (key: string) => this.get(key) ?? null;
  setItem = (key: string, value: string) => void this.set(key, value);
  removeItem = (key: string) => void this.delete(key);
}

let stored: MemoryStorage;

beforeEach(() => {
  stored = new MemoryStorage();
  vi.stubGlobal("localStorage", stored);
});
afterEach(() => vi.unstubAllGlobals());

it("remembers the accepted version (V-21)", () => {
  expect(isNoticeAccepted()).toBe(false);
  acceptNotice();
  expect(isNoticeAccepted()).toBe(true);
  expect([...stored]).toEqual([["hoot_voice_notice", "voice-2"]]);
});

it("asks again when another version was accepted (V-21)", () => {
  stored.set("hoot_voice_notice", "voice-0");
  expect(isNoticeAccepted()).toBe(false);
});

it("forgets the acceptance and tells subscribers about each change (V-22)", () => {
  const seen: boolean[] = [];
  const unsubscribe = subscribeToNotice(() => seen.push(isNoticeAccepted()));
  acceptNotice();
  forgetNotice();
  unsubscribe();
  acceptNotice();
  expect(seen).toEqual([true, false]);
});
