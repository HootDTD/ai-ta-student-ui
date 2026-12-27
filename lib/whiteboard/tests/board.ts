import { vi } from "vitest";
import type { BoardEvent } from "@/lib/inputs/contract";
import { startClock } from "@/lib/inputs/timeline";
import { createBoard } from "../board";

export const openBoard = (events: BoardEvent[]) => createBoard(startClock(1_000), events);

export const stubStorage = () => {
  const stored = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => stored.get(key) ?? null,
    setItem: (key: string, value: string) => stored.set(key, value),
  });
};
