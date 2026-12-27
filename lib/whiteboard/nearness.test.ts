import { describe, expect, it } from "vitest";
import { isNear } from "./nearness";

const control = { left: 100, top: 500, right: 300, bottom: 556 };

describe("isNear", () => {
  it.each([
    ["above", [150, 400, 200, 468], true],
    ["above", [150, 400, 200, 467], false],
    ["left of", [0, 510, 68, 520], true],
    ["left of", [0, 510, 67, 520], false],
    ["right of", [332, 510, 400, 520], true],
    ["right of", [333, 510, 400, 520], false],
    ["below", [150, 588, 200, 600], true],
    ["below", [150, 589, 200, 600], false],
  ] as const)("a stroke %s a control, at %j: %s", (_, bounds, near) => {
    expect(isNear(control, bounds)).toBe(near);
  });
});
