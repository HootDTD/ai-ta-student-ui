import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, it } from "vitest";
import { palette, paper } from "./palette";

const linear = (value: number) => (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);

const luminance = (hex: string) => {
  const rgb = parseInt(hex.slice(1), 16);
  const channel = (shift: number) => linear(((rgb >> shift) & 255) / 255);
  return channel(16) * 0.2126 + channel(8) * 0.7152 + channel(0) * 0.0722;
};

const contrast = (a: string, b: string) => {
  const [dark = 0, light = 0] = [luminance(a), luminance(b)].sort((x, y) => x - y);
  return (light + 0.05) / (dark + 0.05);
};

it.each(Object.entries(palette))("%s reaches 4.5:1 on every paper", (_, inks) => {
  for (const side of ["light", "dark", "model"] as const) {
    expect(contrast(inks[side], paper[side])).toBeGreaterThanOrEqual(4.5);
  }
});

it("paints the board's paper in the design system's own colours", () => {
  const tokens = readFileSync(join(import.meta.dirname, "../../app/styles/tokens.css"), "utf8");
  const panels = [...tokens.matchAll(/--bg-panel:\s*(#[0-9a-f]{6})/g)].map(([, color]) => color);
  expect(panels).toEqual([paper.light, paper.dark]);
});
