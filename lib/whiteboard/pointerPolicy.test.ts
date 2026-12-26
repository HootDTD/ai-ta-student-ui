import { describe, expect, it } from "vitest";
import { visibleShapes } from "@/lib/inputs/timeline";
import { readHistory } from "./history";
import { type Command, type PencilMode, type PointerStep, decide, idlePolicy, isDrag, removeRecentTouch } from "./pointerPolicy";
import { addShapes, updateShapes } from "./scene";
import { box, ink } from "./tests/shapes";

const play = (steps: PointerStep[], device: { pencilMode?: PencilMode; hasTouch?: boolean } = {}): Command[] => {
  let state = idlePolicy;
  let pencilMode = device.pencilMode ?? null;
  return steps.flatMap((step) => {
    const decision = decide(state, step, { pencilMode, hasTouch: device.hasTouch ?? true });
    state = decision.state;
    if (decision.commands.some((command) => command.do === "enter-pencil-mode")) pencilMode = true;
    return decision.commands;
  });
};

const pointer = (input: PointerStep["input"], id: number, buttons: number) =>
  (phase: PointerStep["phase"], time = 0, x = 0, y = 0): PointerStep => ({ phase, id, input, buttons, at: [x, y], time });

const pen = pointer("pen", 1, 1);
const mouse = pointer("mouse", 2, 1);
const finger = pointer("touch", 3, 1);
const otherFinger = pointer("touch", 4, 1);

const begin = (input: PointerStep["input"], erasing = false): Command => ({ do: "begin", input, erasing });

describe("before a pen is seen (W-20)", () => {
  it("draws with one finger", () => {
    expect(play([finger("down"), finger("move", 10), finger("up", 20)])).toEqual([begin("touch"), { do: "extend" }, { do: "finish" }]);
  });

  it("pans and zooms with two fingers and drops the mark the first one made", () => {
    const commands = play([
      finger("down", 0, 100, 100),
      otherFinger("down", 40, 200, 100),
      otherFinger("move", 60, 300, 120),
    ]);
    expect(commands.slice(0, 2)).toEqual([begin("touch"), { do: "discard" }]);
    expect(commands.slice(2)).toEqual([
      { do: "look", from: [150, 100], to: [200, 110], factor: Math.hypot(200, 20) / 100 },
    ]);
  });

  it("keeps a stroke that was well under way when a second finger lands", () => {
    expect(play([finger("down", 0), otherFinger("down", 500)])).toEqual([begin("touch"), { do: "finish" }]);
  });

  it("does not draw with the finger left over from a pinch", () => {
    const commands = play([finger("down"), otherFinger("down"), otherFinger("up"), finger("move"), finger("up"), finger("down")]);
    expect(commands).toEqual([begin("touch"), { do: "discard" }, begin("touch")]);
  });

  it("draws with the main mouse button only", () => {
    expect(play([mouse("down"), mouse("move"), mouse("up")])).toEqual([begin("mouse"), { do: "extend" }, { do: "finish" }]);
    expect(play([pointer("mouse", 2, 2)("down"), pointer("mouse", 2, 2)("move")])).toEqual([]);
    expect(play([mouse("move")])).toEqual([]);
  });
});

describe("pencil mode (W-21)", () => {
  it("starts at the first pen contact and drops the touch stroke in progress", () => {
    const commands = play([finger("down"), finger("move", 10), pen("down", 900), finger("move", 910), finger("up", 920), pen("up", 930)]);
    expect(commands).toEqual([
      begin("touch"),
      { do: "extend" },
      { do: "discard" },
      { do: "enter-pencil-mode" },
      begin("pen"),
      { do: "finish" },
    ]);
  });

  it("removes only touch ink that ended less than 500 ms before", () => {
    const touch = (id: string, t1: number) => ink(id, [[0, 0, 0, t1]], { input: "touch", t1 });
    const drawn = [touch("early", 500), ink("pen", [[0, 0, 1, 800]], { t1: 800 }), touch("palm-1", 501), touch("palm-2", 900)]
      .reduce((events, shape) => addShapes(events, [shape], shape.t1), addShapes([], [{ ...touch("carried", 0), carried: true }], 0));
    const cleaned = removeRecentTouch(drawn, 1_000);
    expect(visibleShapes(cleaned).map(({ id }) => id)).toEqual(["carried", "early", "pen"]);
    expect(cleaned.slice(drawn.length)).toMatchObject([
      { op: "remove", ids: ["palm-2"], cause: "undo" },
      { op: "remove", ids: ["palm-1"], cause: "undo" },
    ]);
    expect(readHistory(cleaned).undoable).toHaveLength(2);
  });

  it("keeps ink that was drawn long ago and changed just now, and still removes a fresh palm (W-7)", () => {
    const touch = (id: string, end: number) => ink(id, [[0, 0, 0, end - 200], [9, 0, 0, end]], { input: "touch", t1: end });
    const drawn = addShapes([], [touch("early", 1_000)], 1_000);
    const changed = updateShapes(drawn, [{ ...touch("early", 1_000), color: "amber" }], 5_900);
    const cleaned = removeRecentTouch(addShapes(changed, [touch("palm", 5_950)], 5_950), 6_000);
    expect(visibleShapes(cleaned)).toMatchObject([{ id: "early", color: "amber", t1: 5_900 }]);
  });

  it("leaves other shapes alone", () => {
    const drawn = addShapes([], [box("a", { t1: 990 })], 990);
    expect(removeRecentTouch(drawn, 1_000)).toBe(drawn);
  });

  it("ignores one finger, still pans with two", () => {
    const steps = [finger("down"), finger("move", 10, 5, 5), otherFinger("down", 20, 105, 5), finger("move", 30, 5, 25)];
    expect(play(steps, { pencilMode: true })).toEqual([
      { do: "look", from: [55, 5], to: [55, 15], factor: Math.hypot(100, 20) / 100 },
    ]);
  });

  it("ignores every touch while the pen is down", () => {
    const steps = [finger("down"), otherFinger("down"), pen("down"), finger("move", 0, 9, 9), pen("move"), pointer("touch", 5, 1)("down"), pen("up"), finger("move", 0, 50, 50)];
    expect(play(steps, { pencilMode: true })).toEqual([begin("pen"), { do: "extend" }, { do: "finish" }]);
  });

  it("is never entered on a device without touch, or after the student chose to draw with a finger", () => {
    expect(play([pen("down")], { hasTouch: false })).toEqual([begin("pen")]);
    expect(play([pen("down"), pen("up"), finger("down")], { pencilMode: false })).toEqual([begin("pen"), { do: "finish" }, begin("touch")]);
  });
});

describe("pen buttons (W-12)", () => {
  it("erases with the eraser end and draws again with the tip", () => {
    const eraserEnd = pointer("pen", 1, 32);
    expect(play([eraserEnd("down"), eraserEnd("move"), eraserEnd("up"), pen("down")], { pencilMode: true })).toEqual([
      begin("pen", true),
      { do: "extend" },
      { do: "finish" },
      begin("pen"),
    ]);
  });

  it("never draws with a barrel button", () => {
    const barrel = pointer("pen", 1, 2);
    expect(play([barrel("down"), barrel("move"), barrel("up")])).toEqual([]);
  });
});

describe("pointercancel (W-25)", () => {
  it("keeps what the pen drew and drops what a finger drew", () => {
    expect(play([pen("down"), pen("move"), pen("cancel")], { pencilMode: true }).at(-1)).toEqual({ do: "finish" });
    expect(play([finger("down"), finger("move"), finger("cancel")]).at(-1)).toEqual({ do: "discard" });
  });
});

describe("drag threshold (W-13)", () => {
  it.each([["mouse", 4], ["pen", 4], ["touch", 6]] as const)("is a drag for a %s from %i px", (input, distance) => {
    expect(isDrag(input, [10, 10], [10 + distance - 0.1, 10])).toBe(false);
    expect(isDrag(input, [10, 10], [10, 10 - distance])).toBe(true);
  });
});
