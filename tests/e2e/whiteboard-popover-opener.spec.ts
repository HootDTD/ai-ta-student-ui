import { expect, test, type Page } from "@playwright/test";
import { button, sketchButton } from "./support/composer";
import { resetMock } from "./support/mock";
import { type Point } from "./support/pointer";
import { boxOf, canvas, drawWithMouse, group, openBoard, panel, strip, TABLET } from "./support/whiteboard";

test.beforeEach(resetMock);

const PAPER: Point = [400, 500];

test.describe("focus while a popover is open", () => {
  test("Tab enters More after a mouse press, and a choice gives focus back to the drawing", async ({ page }) => {
    await openBoard(page);
    await button(page, "More").click();
    await expect(button(page, "More")).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(button(page, "Clear board")).toBeFocused();
    await button(page, "Zoom to fit").click();
    await expect(canvas(page)).toBeFocused();
    await button(page, "More").click();
    await button(page, "More").click();
    await expect(canvas(page)).toBeFocused();
  });

  for (const [closing, close] of [
    ["Escape", (page: Page) => page.keyboard.press("Escape")],
    ["a press on the paper", (page: Page) => page.mouse.click(...PAPER)],
  ] as const) {
    test(`a colour picked by mouse keeps its place for Tab until ${closing} gives focus back`, async ({ page }) => {
      await openBoard(page);
      await button(page, "Colour").click();
      await button(page, "Amber").click();
      await page.keyboard.press("Tab");
      await expect(button(page, "Violet")).toBeFocused();
      await button(page, "Red").click();
      await close(page);
      await expect(group(page, "Colour")).toHaveCount(0);
      await expect(canvas(page)).toBeFocused();
      await expect(canvas(page)).toHaveCSS("outline-style", "none");
    });
  }
});

test("More ends with its button, inside the board window", async ({ page }) => {
  await openBoard(page);
  await drawWithMouse(page, PAPER, [600, 500]);
  await button(page, "Done").click();
  await sketchButton(page).click();
  await expect(button(page, "Update")).toBeVisible();
  await expect(panel(page)).toHaveCSS("transform", "none");
  await button(page, "More").click();
  await expect(group(page, "More")).toHaveCSS("transform", "none");
  const [menu, opener] = [await boxOf(group(page, "More")), await boxOf(button(page, "More"))];
  expect(menu.x + menu.width).toBeCloseTo(opener.x + opener.width, 0);
});

test.describe("on a touch screen", () => {
  const opener = (page: Page, name: string) => page.locator("button[aria-expanded]").and(button(page, name));
  const face = (page: Page, name: string) => opener(page, name).locator("> span");

  for (const viewport of [TABLET.viewport, { width: 390, height: 844 }]) {
    test.describe(`${viewport.width} px wide`, () => {
      test.use({ ...TABLET, viewport });
      test("the button of an open popover is marked, and an active tool keeps its own mark", async ({ page }) => {
        await openBoard(page);
        for (const name of ["Colour", "More"]) {
          const closed = await face(page, name).evaluate((element) => getComputedStyle(element).backgroundColor);
          await button(page, name).tap();
          await expect(face(page, name)).not.toHaveCSS("background-color", closed);
          await button(page, name).tap();
          await expect(group(page, name)).toHaveCount(0);
          await expect(face(page, name)).toHaveCSS("background-color", closed);
        }
        await button(page, "Select").tap();
        await expect(face(page, "Select")).toHaveCSS("background-color", "rgb(0, 0, 0)");
        await button(page, "Select").tap();
        await expect(opener(page, "Select")).toHaveAttribute("aria-expanded", "true");
        await expect(face(page, "Select")).toHaveCSS("background-color", "rgb(0, 0, 0)");
      });
    });
  }

  test.describe("a phone", () => {
    test.use({ ...TABLET, viewport: { width: 390, height: 844 } });
    test("the colours are centred on the strip", async ({ page }) => {
      await openBoard(page);
      await button(page, "Colour").tap();
      const colours = group(page, "Colour").first();
      await expect(colours).toHaveCSS("transform", "none");
      const [panelBox, tools] = [await boxOf(colours), await boxOf(strip(page))];
      expect(panelBox.x + panelBox.width / 2).toBeCloseTo(tools.x + tools.width / 2, 0);
      expect(panelBox.x).toBeGreaterThanOrEqual(16);
    });
  });
});
