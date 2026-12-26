import { expect, test, type Page } from "@playwright/test";
import { button, expectShapes, sketchButton, tile } from "./support/composer";
import { resetMock } from "./support/mock";
import { signIn } from "./support/signIn";
import {
  bar, barButton, board, boxOf, canvas, drawRect, drawWithMouse, editor, expectInkAt, FITTED, expectPaperAt, kindsOf, mouseHand, onlyBox, openBoard, openBoardInNewTab, panel, writeText,
} from "./support/whiteboard";

test.beforeEach(resetMock);

const sheet = (page: Page) => page.getByRole("dialog", { name: "Keyboard shortcuts" });

test.describe("keys (W-10)", () => {
  test("one letter switches to each drawing tool", async ({ page }) => {
    await openBoard(page);
    const keys = [["p", "ink"], ["r", "rect"], ["o", "ellipse"], ["a", "arrow"], ["l", "line"], ["d", "ink"]] as const;
    for (const [index, [key]] of keys.entries()) {
      await page.keyboard.press(key);
      await drawWithMouse(page, [300 + index * 120, 300], [380 + index * 120, 360]);
    }
    expect(kindsOf(await expectShapes(page, keys.length))).toEqual(keys.map(([, kind]) => kind));
    await page.keyboard.press("e");
    await drawWithMouse(page, [280, 330], [1_000, 330]);
    await expectShapes(page, 0);
  });

  test("H pans, and Space pans only while it is held", async ({ page }) => {
    await openBoard(page);
    await drawWithMouse(page, [500, 300], [600, 300]);
    await page.keyboard.press("h");
    await expect(canvas(page)).toHaveCSS("cursor", "grab");
    await drawWithMouse(page, [500, 500], [500, 600]);
    await expectInkAt(page, [550, 400]);
    await page.keyboard.press("p");
    await page.keyboard.down("Space");
    await expect(canvas(page)).toHaveCSS("cursor", "grab");
    await drawWithMouse(page, [500, 600], [500, 500]);
    await page.keyboard.up("Space");
    await expect(canvas(page)).toHaveCSS("cursor", "crosshair");
    await expectInkAt(page, [550, 300]);
    await expectShapes(page, 1);
  });

  test("Shift+1 fits the drawing and Shift+0 returns to 100%", async ({ page }) => {
    await openBoard(page);
    await drawWithMouse(page, [100, 200], [300, 200]);
    await page.mouse.wheel(0, 2_000);
    await expectPaperAt(page, [200, 200]);
    await page.keyboard.press("Shift+Digit1");
    await expectInkAt(page, FITTED);
    await page.keyboard.press("Control+=");
    await expectInkAt(page, [580, 379]);
    await page.keyboard.press("Shift+Digit0");
    await expectPaperAt(page, [580, 412]);
  });

  test("a control pressed with the pointer gives focus back to the drawing area, with the keyboard it keeps it", async ({ page }) => {
    await openBoard(page);
    await drawRect(page);
    await barButton(page, "Larger").click();
    await expect(canvas(page)).toBeFocused();
    await barButton(page, "Larger").press("Enter");
    await expect(barButton(page, "Larger")).toBeFocused();
    await barButton(page, "Delete").press("Enter");
    await expect(canvas(page)).toBeFocused();
    await page.keyboard.press("o");
    await drawWithMouse(page, [500, 300], [600, 400]);
    expect(kindsOf(await expectShapes(page, 1))).toEqual(["ellipse"]);
  });

  test("a switch in the shortcuts sheet turns them off, and is remembered", async ({ page }) => {
    await openBoard(page);
    await page.keyboard.press("?");
    await expect(sheet(page)).toBeVisible();
    await sheet(page).getByRole("switch", { name: "Single-letter shortcuts" }).click();
    await page.keyboard.press("Escape");
    await expect(sheet(page)).toBeHidden();
    await expect(canvas(page)).toBeFocused();
    await page.keyboard.press("r");
    await drawWithMouse(page, [500, 300], [600, 400]);
    expect(kindsOf(await expectShapes(page, 1))).toEqual(["ink"]);
    await page.keyboard.press("Control+z");
    await expectShapes(page, 0);

    const tab = await openBoardInNewTab(page);
    await tab.keyboard.press("r");
    await drawWithMouse(tab, [500, 300], [600, 400]);
    expect(kindsOf(await expectShapes(tab, 1))).toEqual(["ink"]);
  });
});

test("the shortcuts sheet starts on Back, stays inside the board window and keeps its header", async ({ page }) => {
  await openBoard(page);
  await page.keyboard.press("?");
  const close = button(page, "← Back");
  await expect(close).toBeFocused();
  await expect(close).toHaveCSS("outline-style", "solid");
  const card = sheet(page).locator("> div").last();
  await expect(card).toHaveCSS("transform", "none");
  const [window, inside, header] = [await boxOf(panel(page)), await boxOf(card), await boxOf(close)];
  expect(inside.y).toBeGreaterThan(window.y);
  expect(inside.y + inside.height).toBeLessThan(window.y + window.height);
  const last = sheet(page).getByText("Show these shortcuts");
  await expect(last).not.toBeInViewport();
  await page.mouse.move(720, 450);
  await page.mouse.wheel(0, 1_000);
  await expect(last).toBeInViewport({ ratio: 1 });
  expect(await boxOf(close)).toEqual(header);
});

test.describe("shapes (W-13, W-14)", () => {
  test("a drag draws, Shift constrains, and Select follows with the shape selected", async ({ page }) => {
    await openBoard(page);
    await page.keyboard.press("r");
    const hand = mouseHand(page);
    await hand.down([500, 300]);
    await hand.move([503, 300]);
    await expect(bar(page)).toBeHidden();
    await page.keyboard.down("Shift");
    await hand.move([700, 350]);
    await expectInkAt(page, [600, 500]);
    await hand.up();
    await page.keyboard.up("Shift");
    expect(await onlyBox(page)).toMatchObject({ w: 200, h: 200 });
    await expect(bar(page)).toBeVisible();
    await drawWithMouse(page, [500, 350], [540, 350]);
    await expectShapes(page, 1);
  });

  test("a click places a default shape at every zoom", async ({ page }) => {
    await openBoard(page);
    await page.keyboard.press("r");
    await page.mouse.click(600, 400);
    expect(await onlyBox(page)).toMatchObject({ w: 160, h: 100 });
    await page.keyboard.press("Control+z");
    await page.keyboard.press("Control+=");
    await page.keyboard.press("Control+=");
    await page.keyboard.press("r");
    await page.mouse.click(600, 400);
    expect(await onlyBox(page)).toMatchObject({ w: 80, h: 50 });
  });
});

test("Escape finishes text, deselects, returns to Select, and never closes the board (W-7)", async ({ page }) => {
  await openBoard(page);
  await writeText(page, [500, 300], "mg");
  await page.keyboard.press("Escape");
  await expect(editor(page)).toBeHidden();
  await expect(bar(page)).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(bar(page)).toBeHidden();
  await page.keyboard.press("p");
  await page.keyboard.press("Escape");
  await expect(canvas(page)).toHaveCSS("cursor", "default");
  for (let press = 0; press < 10; press += 1) await page.keyboard.press("Escape");
  await expect(board(page)).toBeVisible();
  await expect(canvas(page)).toBeFocused();
  await expectShapes(page, 1);
});

for (const modifier of ["Control", "Meta"]) {
  test(`${modifier}+Enter is Done, also while a text is being written (W-8)`, async ({ page }) => {
    await openBoard(page);
    await page.keyboard.press(`${modifier}+Enter`);
    await expect(board(page)).toBeVisible();
    await writeText(page, [500, 300], "T = 2N");
    await page.keyboard.press(`${modifier}+Enter`);
    await expect(board(page)).toBeHidden();
    await expect(tile(page)).toBeVisible();
    expect(await expectShapes(page, 1)).toMatchObject([{ text: "T = 2N" }]);
  });
}

test("the keyboard alone opens the board, places a rectangle, moves it and finishes (A-4)", async ({ page }) => {
  await signIn(page);
  await sketchButton(page).press("Enter");
  await expect(panel(page)).toHaveCSS("transform", "none");
  await page.keyboard.press("r");
  await page.keyboard.press("Enter");
  expect(await onlyBox(page)).toEqual({ x: -80, y: 14, w: 160, h: 100 });
  await page.keyboard.press("Shift+ArrowRight");
  await expect.poll(() => onlyBox(page)).toEqual({ x: -70, y: 14, w: 160, h: 100 });
  await page.keyboard.press("Shift+Tab");
  await expect(button(page, "Done")).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(board(page)).toBeHidden();
  await expect(tile(page)).toBeVisible();
});
