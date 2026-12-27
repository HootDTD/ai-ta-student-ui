import type { Page } from "@playwright/test";
import { button } from "../support/composer";
import { between, draw, openPen } from "../support/pointer";
import { canvas, centerOf, openSketch, writeText } from "../support/whiteboard";
import { drawBox, onHome } from "./onHome";

const onBoard = (...names: string[]) => async (page: Page) => {
  await openSketch(page);
  for (const name of names) await button(page, name).click();
};

export const BOARD = onHome([
  { name: "empty", act: onBoard() },
  { name: "forty-shapes", seeded: true, act: onBoard() },
  { name: "selection", act: async (page) => { await openSketch(page); await drawBox(page); await page.keyboard.press("v"); } },
  { name: "colour", seeded: true, act: onBoard("Colour") },
  { name: "variants", seeded: true, act: onBoard("Select", "Select") },
  { name: "more", seeded: true, act: onBoard("More") },
  { name: "shortcuts", seeded: true, act: onBoard("More", "Keyboard shortcuts") },
  { name: "text", act: async (page) => { await openSketch(page); await writeText(page, await centerOf(canvas(page)), "F = ma"); } },
  {
    name: "pencil-chip",
    act: async (page) => {
      await openSketch(page);
      const [x, y] = await centerOf(canvas(page));
      await draw(await openPen(page), between([x - 80, y], [x + 80, y + 40], 8));
    },
  },
]);
