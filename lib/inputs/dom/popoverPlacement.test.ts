import { expect, it } from "vitest";
import { placePopover } from "./popoverPlacement";

const panel = { width: 200, height: 100 };
const viewport = { width: 390, height: 844 };

it.each([
  { place: "below its anchor, centred", anchor: { left: 150, top: 10, bottom: 54, width: 44 }, align: "center", expected: { left: 72, top: 62 } },
  { place: "with its end at the anchor's", anchor: { left: 250, top: 10, bottom: 54, width: 44 }, align: "end", expected: { left: 94, top: 62 } },
  { place: "centred on the screen", anchor: { left: 299, top: 780, bottom: 840, width: 48 }, align: "screen", expected: { left: 95, top: 672 } },
  { place: "above when there is no room below", anchor: { left: 150, top: 780, bottom: 824, width: 44 }, align: "center", expected: { left: 72, top: 672 } },
  { place: "8 px inside the left edge", anchor: { left: 0, top: 10, bottom: 54, width: 44 }, align: "center", expected: { left: 8, top: 62 } },
  { place: "8 px inside the right edge", anchor: { left: 346, top: 10, bottom: 54, width: 44 }, align: "center", expected: { left: 182, top: 62 } },
] as const)("opens $place", ({ anchor, align, expected }) => {
  expect(placePopover(anchor, panel, viewport, align)).toEqual(expected);
});

it("stays on screen when it fits on neither side", () => {
  expect(placePopover({ left: 150, top: 40, bottom: 84, width: 44 }, panel, { width: 390, height: 120 }, "center").top).toBe(8);
});
