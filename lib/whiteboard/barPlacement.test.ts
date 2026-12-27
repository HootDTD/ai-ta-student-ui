import { describe, expect, it } from "vitest";
import { isOnPaper, placeBar } from "./barPlacement";

const width = 1_000;
const band = { top: 8, bottom: 712 };

describe("place of the selection bar (W-35)", () => {
  it("sits centred above the selection", () => {
    expect(placeBar([400, 300, 600, 400], width, band)).toEqual([372, 232]);
  });

  it("goes below when there is no room above", () => {
    expect(placeBar([400, 40, 600, 400], width, band)).toEqual([372, 412]);
  });

  it("keeps out of the space other floating controls take", () => {
    expect(placeBar([400, 100, 600, 400], width, { top: 60, bottom: 712 })).toEqual([372, 412]);
    expect(placeBar([400, 100, 600, 700], width, { top: 60, bottom: 712 })).toEqual([372, 60]);
    expect(placeBar([400, 40, 600, 600], width, { top: 8, bottom: 660 })).toEqual([372, 8]);
  });

  it.each([
    { place: "left", frame: [-500, 300, -400, 400], expected: [8, 232] },
    { place: "right", frame: [1_400, 300, 1_500, 400], expected: [736, 232] },
    { place: "above", frame: [400, -500, 600, -400], expected: [372, 8] },
    { place: "below", frame: [400, 1_300, 600, 1_400], expected: [372, 656] },
    { place: "around", frame: [-10, -10, 1_010, 810], expected: [372, 8] },
  ] as const)("stays on the board, clear of the tool strip, for a selection $place", ({ frame, expected }) => {
    expect(placeBar([...frame], width, band)).toEqual(expected);
  });
});

it.each([
  { frame: [-50, 300, 1, 400], expected: true },
  { frame: [-50, 300, 0, 400], expected: false },
  { frame: [1_000, 300, 1_100, 400], expected: false },
  { frame: [400, -100, 600, 0], expected: false },
  { frame: [400, 799, 600, 900], expected: true },
  { frame: [400, 800, 600, 900], expected: false },
] as const)("a selection at $frame is on the paper: $expected", ({ frame, expected }) => {
  expect(isOnPaper([...frame], { width, height: 800 })).toBe(expected);
});
