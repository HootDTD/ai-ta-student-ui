import { describe, expect, it } from "vitest";
import type { BoardEvent } from "@/lib/inputs/contract";
import { add, rect, remove } from "./tests/shapes";
import { append, visibleShapes } from "./index";

const visibleIds = (events: BoardEvent[]) => visibleShapes(events).map(({ id }) => id);

describe("board log", () => {
  it("appends without changing the log it was given (TL-3)", () => {
    const atDone = [add(10, rect("a"))];
    const later = append(atDone, remove(20, "a", "erase"));

    expect(atDone).toEqual([add(10, rect("a"))]);
    expect(later).toEqual([add(10, rect("a")), remove(20, "a", "erase")]);
  });

  it("shows the latest version of each shape in drawing order", () => {
    const moved = rect("a", { x: 50, t1: 30 });
    const events: BoardEvent[] = [
      add(10, rect("a")),
      add(20, rect("b")),
      { t: 30, op: "update", id: "a", shape: moved },
    ];

    expect(visibleShapes(events)).toEqual([moved, rect("b")]);
  });

  it("hides removed shapes and puts restored ones back in their place", () => {
    const cleared: BoardEvent[] = [
      add(10, rect("a")),
      add(20, rect("b")),
      { t: 30, op: "remove", ids: ["a", "b"], cause: "erase" },
    ];

    expect(visibleIds(cleared)).toEqual([]);
    expect(visibleIds([...cleared, { t: 40, op: "restore", ids: ["b"] }])).toEqual(["b"]);
    expect(visibleIds([...cleared, { t: 40, op: "restore", ids: ["b", "a"] }])).toEqual(["a", "b"]);
  });

  it("keeps an update made before a remove and restore", () => {
    const moved = rect("a", { x: 50 });
    const events: BoardEvent[] = [
      add(10, rect("a")),
      { t: 20, op: "update", id: "a", shape: moved },
      remove(30, "a", "undo"),
      { t: 40, op: "restore", ids: ["a"] },
    ];

    expect(visibleShapes(events)).toEqual([moved]);
  });

  it("rejects a log that changes a shape it never added", () => {
    expect(() => visibleShapes([remove(10, "a", "erase")])).toThrow("changes shape a before adding it");
  });
});
