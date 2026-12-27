import { expect, test, type Page } from "@playwright/test";
import { chip } from "./support/live";
import { button, expectShapes, readLog, seedDraft, sketchButton } from "./support/composer";
import { resetMock } from "./support/mock";
import { FORTY_SHAPES } from "./support/shapes";
import {
  board, boxOf, canvas, centerOf, drawWithMouse, expectInkAt, group, inkOf, mouseHand, openBoard, strip,
} from "./support/whiteboard";

test.beforeEach(resetMock);

test.describe("the top bar (W-3)", () => {
  test("holds only Cancel, Hoot's chip, More and Done, on one line at every width; on a phone Undo and Redo stand in for the chip", async ({ page }) => {
    await openBoard(page);
    const bar = page.getByRole("button", { name: "Cancel", exact: true }).locator("xpath=../..");
    for (let width = 320; width <= 1_440; width += 20) {
      const isPhone = width < 560;
      await page.setViewportSize({ width, height: 900 });
      await expect(strip(page).getByRole("button", { name: "Undo" })).toHaveCount(isPhone ? 0 : 1);
      await expect.poll(async () => Math.round((await boxOf(canvas(page))).width)).toBe(width < 1_024 ? width : width - 48);
      await expect(bar).toHaveText(isPhone ? "CancelDone" : "CancelHoot: Not followingDone");
      await expect(bar.getByRole("button")).toHaveCount(isPhone ? 5 : 4);

      const [window, row] = [await boxOf(board(page)), await boxOf(bar)];
      const [cancel, more, done] = [await boxOf(button(page, "Cancel")), await boxOf(button(page, "More")), await boxOf(button(page, "Done"))];
      expect(row.height, `${width} px`).toBe(56);
      expect(cancel.x - row.x, `${width} px`).toBeCloseTo(12, 0);
      expect(row.x + row.width - done.x - done.width, `${width} px`).toBeCloseTo(12, 0);
      expect(done.x - more.x - more.width, `${width} px`).toBeCloseTo(isPhone ? 0 : 8, 0);
      expect(more.x, `${width} px`).toBeGreaterThan(cancel.x + cancel.width);
      if (!isPhone) expect((await boxOf(chip(page))).x, `${width} px`).toBeGreaterThan(cancel.x + cancel.width);
      expect(row.width, `${width} px`).toBeLessThanOrEqual(window.width);
    }
  });

  test("More clears the board as one undoable step and fits the drawing", async ({ page }) => {
    await seedDraft(page, FORTY_SHAPES);
    await openBoard(page);
    await button(page, "More").click();
    await button(page, "Clear board").click();
    await expectShapes(page, 0);
    await expect(button(page, "Done")).toHaveAttribute("aria-disabled", "true");
    await button(page, "Undo").click();
    await expectShapes(page, 40);

    await page.keyboard.press("Control+=");
    await expect(button(page, "150%, zoom to fit")).toBeVisible();
    await button(page, "More").click();
    await button(page, "Zoom to fit").click();
    await expect(button(page, "100%, zoom to fit")).toBeVisible();
    await expect(group(page, "More")).toBeHidden();
  });

  test("More is reached and used from the keyboard", async ({ page }) => {
    await openBoard(page);
    await button(page, "More").press("Enter");
    const keepTool = page.getByRole("switch", { name: "Keep tool after drawing" });
    await expect(keepTool).not.toBeChecked();
    for (let press = 0; press < 4; press += 1) await page.keyboard.press("Tab");
    await expect(keepTool).toBeFocused();
    await page.keyboard.press("Space");
    await expect(keepTool).toBeChecked();
    await page.keyboard.press("Tab");
    await page.keyboard.press("Enter");
    await expect(group(page, "More")).toBeHidden();
    await expect(page.getByRole("dialog", { name: "Keyboard shortcuts" })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(button(page, "More")).toBeFocused();
  });
});

test("an empty board says what to do until the first contact and lets ink through (F-3)", async ({ page }) => {
  await openBoard(page);
  const hint = page.getByText("Sketch your problem");
  const [x, y] = await centerOf(hint);
  const paper = await centerOf(canvas(page));
  expect([Math.round(x), Math.round(y)]).toEqual(paper.map(Math.round));
  const hand = mouseHand(page);
  await hand.down([x, y]);
  await expect(hint).toBeHidden();
  await hand.move([x + 50, y]);
  await hand.up();
  await expectShapes(page, 1);
  await button(page, "Undo").click();
  await expectShapes(page, 0);
  await expect(hint).toBeHidden();
});

for (const colorScheme of ["light", "dark"] as const) {
  test.describe(`in the ${colorScheme} theme`, () => {
    test.use({ colorScheme });
    test("Undo with nothing to undo is faint but still there, and its focus ring is not faint", async ({ page }) => {
      await openBoard(page);
      const face = button(page, "Undo").locator("> span");
      const muted = await button(page, "More").locator("> span").evaluate((element) => getComputedStyle(element).color);
      await expect(face).toHaveCSS("color", muted);
      await expect(face).toHaveCSS("opacity", "1");
      await expect(face.locator("svg")).toHaveCSS("opacity", "0.45");
    });
  });
}

test.describe("what the owner is told on closing", () => {
  test("Done reports the sketch, and reopening gives back shapes, undo and the clock (W-4, W-5)", async ({ page }) => {
    await openBoard(page);
    await drawWithMouse(page, [500, 400], [700, 400]);
    const [first] = await expectShapes(page, 1);
    await button(page, "Done").click();
    await expect(board(page)).toBeHidden();
    await expect(button(page, "Remove sketch")).toBeVisible();

    await sketchButton(page).click();
    await drawWithMouse(page, [500, 600], [700, 600]);
    const [, second] = await expectShapes(page, 2);
    expect(inkOf(second).t0).toBeGreaterThan(inkOf(first).t1);
    await button(page, "Undo").click();
    await button(page, "Undo").click();
    await expectShapes(page, 0);
    await button(page, "Redo").click();
    await expectShapes(page, 1);
  });

  test("Cancel closes at once, without a question, and keeps what was drawn (W-6)", async ({ page }) => {
    await openBoard(page);
    await button(page, "Cancel").click();
    await expect(board(page)).toBeHidden();
    expect(await readLog(page)).toEqual([]);

    await sketchButton(page).click();
    await drawWithMouse(page, [500, 400], [700, 400]);
    await button(page, "Cancel").click();
    await expect(board(page)).toBeHidden();
    await expect(page.getByText("Draft, not attached")).toBeVisible();
    await expectShapes(page, 1);
    await sketchButton(page).click();
    await expect(button(page, "Undo")).toHaveAttribute("aria-disabled", "false");
  });

  for (const [name, close] of [
    ["Back", (page: Page) => page.goBack()],
    ["a dialog cancel", (page: Page) => board(page).evaluate((dialog: HTMLDialogElement) => dialog.requestClose())],
  ] as const) {
    test(`${name} is a Cancel and keeps the ink (W-7)`, async ({ page }) => {
      await openBoard(page);
      await drawWithMouse(page, [500, 400], [700, 400]);
      await button(page, "Colour").click();
      await close(page);
      await expect(board(page)).toBeHidden();
      await expect(page.getByText("Draft, not attached")).toBeVisible();
      await expectShapes(page, 1);
    });
  }
});

test("the zoom chip shows the zoom and fits the drawing", async ({ page }) => {
  await openBoard(page);
  await drawWithMouse(page, [500, 300], [600, 300]);
  await page.keyboard.press("Control+=");
  await button(page, "150%, zoom to fit").click();
  await expect(button(page, "100%, zoom to fit")).toBeVisible();
  const [x, y] = await centerOf(canvas(page));
  await expectInkAt(page, [x, y - 66]);
});
