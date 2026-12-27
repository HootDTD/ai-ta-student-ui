import { expect, test } from "@playwright/test";
import { expectShapes } from "./support/composer";
import { resetMock } from "./support/mock";
import { draw, openPen, openTouch } from "./support/pointer";
import {
  bar, barButton, boxOf, canvas, centerOf, drawRect, drawWithFinger, drawWithMouse, editor, expectInkAt, expectPaperAt, kindsOf, mouseHand, onlyBox, openBoard, rectOf, TABLET,
} from "./support/whiteboard";

test.beforeEach(resetMock);

test.describe("Select (W-16)", () => {
  test("clicks, shift-clicks and draws a marquee", async ({ page }) => {
    await openBoard(page);
    await drawRect(page, [300, 300], [400, 400]);
    await drawRect(page, [500, 300], [600, 400]);
    await drawRect(page, [700, 300], [800, 400]);
    await page.mouse.click(300, 350);
    await page.keyboard.down("Shift");
    await page.mouse.click(500, 350);
    await page.keyboard.up("Shift");
    await page.keyboard.press("Delete");
    await expectShapes(page, 1);
    await page.keyboard.press("Control+z");
    await expectShapes(page, 3);
    await drawWithMouse(page, [650, 450], [250, 250]);
    await page.keyboard.press("Backspace");
    await expectShapes(page, 1);
    await expectInkAt(page, [700, 350]);
  });

  test("moves with the pointer and resizes from a corner", async ({ page }) => {
    await openBoard(page);
    await drawRect(page);
    const before = await onlyBox(page);
    const hand = mouseHand(page);
    await hand.down([500, 350]);
    await hand.move([537, 381]);
    await expectInkAt(page, [537, 400]);
    await expectPaperAt(page, [500, 320]);
    await expectInkAt(page, [529, 360]);
    await expect(bar(page)).toBeHidden();
    await hand.up();
    await expect.poll(() => onlyBox(page)).toEqual({ ...before, x: before.x + 37, y: before.y + 31 });
    await page.mouse.move(745, 439);
    await expect(canvas(page)).toHaveCSS("cursor", "nwse-resize");
    await drawWithMouse(page, [745, 439], [795, 459]);
    await expect.poll(() => onlyBox(page)).toEqual({ x: before.x + 37, y: expect.closeTo(before.y + 31), w: 250, h: 120 });
  });

  test("arrow keys nudge by 1 px, by 10 px with Shift, once per hold", async ({ page }) => {
    await openBoard(page);
    await drawRect(page);
    const before = await onlyBox(page);
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("Shift+ArrowDown");
    await expect.poll(() => onlyBox(page)).toEqual({ ...before, x: before.x + 1, y: before.y + 10 });
    for (let repeat = 0; repeat < 5; repeat += 1) await page.keyboard.down("ArrowLeft");
    await page.keyboard.up("ArrowLeft");
    await expect.poll(() => onlyBox(page)).toEqual({ ...before, x: before.x - 4, y: before.y + 10 });
    await page.keyboard.press("Control+z");
    await expect.poll(() => onlyBox(page)).toEqual({ ...before, x: before.x + 1, y: before.y + 10 });
  });

  for (const modifier of ["Control", "Meta"]) {
    test(`${modifier} with A, D, C and V selects, duplicates, copies and pastes; Z and Y undo and redo (W-17)`, async ({ page }) => {
      await openBoard(page);
      await drawRect(page, [300, 300], [400, 400]);
      await drawRect(page, [500, 300], [600, 400]);
      await page.keyboard.press(`${modifier}+a`);
      await page.keyboard.press(`${modifier}+d`);
      await expectShapes(page, 4);
      await page.keyboard.press(`${modifier}+c`);
      await page.keyboard.press(`${modifier}+v`);
      const shapes = await expectShapes(page, 6);
      const first = rectOf(shapes.at(0));
      expect(rectOf(shapes.at(4))).toEqual({ ...first, x: first.x + 32, y: first.y + 32 });
      await page.keyboard.press(`${modifier}+z`);
      await expectShapes(page, 4);
      await page.keyboard.press(`${modifier}+z`);
      await expectShapes(page, 2);
      await page.keyboard.press(`${modifier}+Shift+z`);
      await expectShapes(page, 4);
      await page.keyboard.press(`${modifier}+y`);
      await expectShapes(page, 6);
    });
  }
});

test.describe("the selection bar (W-35)", () => {
  test("moves to a tap, scales, duplicates and deletes", async ({ page }) => {
    await openBoard(page);
    await drawRect(page);
    const before = await onlyBox(page);
    await barButton(page, "Move").click();
    await expect(barButton(page, "Move")).toHaveAttribute("aria-pressed", "true");
    await expect(bar(page).getByRole("status")).toHaveText("Tap where it should go");
    await page.mouse.click(700, 550);
    await expect.poll(() => onlyBox(page)).toEqual({ ...before, x: before.x + 100, y: before.y + 200 });
    await barButton(page, "Larger").click();
    await expect.poll(() => onlyBox(page)).toMatchObject({ w: 250, h: 125 });
    await barButton(page, "Smaller").click();
    await expect.poll(() => onlyBox(page)).toMatchObject({ w: 200, h: 100 });
    await barButton(page, "Duplicate").click();
    await expectShapes(page, 2);
    await barButton(page, "Delete").click();
    await expectShapes(page, 1);
    await expect(bar(page)).toBeHidden();
  });

  test("scales again at the same place, one undo step a press", async ({ page }) => {
    await openBoard(page);
    await drawRect(page);
    const placed = await boxOf(bar(page));
    const larger = await centerOf(barButton(page, "Larger"));
    for (const w of [250, 312.5, 390.625]) {
      await page.mouse.click(...larger);
      await expect.poll(() => onlyBox(page)).toMatchObject({ w: expect.closeTo(w, 1) });
    }
    for (const w of [312.5, 250, 200]) {
      await page.keyboard.press("Control+z");
      await expect.poll(() => onlyBox(page)).toMatchObject({ w: expect.closeTo(w, 1) });
    }
    await expect.poll(() => boxOf(bar(page))).toEqual(placed);
    await page.mouse.click(...larger);
    await page.keyboard.press("Shift+ArrowRight");
    await expect.poll(async () => (await boxOf(bar(page))).y).toBeLessThan(placed.y);
  });

  test("is gone while the selected shape is out of view, and comes back with it", async ({ page }) => {
    await openBoard(page);
    await drawRect(page, [500, 300], [700, 400]);
    await page.mouse.wheel(0, 2_000);
    await expect(bar(page)).toBeHidden();
    await page.mouse.wheel(0, -2_000);
    await expect(bar(page)).toBeVisible();
  });

  test.describe("on a phone that is turned", () => {
    test.use({ ...TABLET, viewport: { width: 390, height: 844 } });
    test("does not offer to change a shape the student cannot see", async ({ page }) => {
      await openBoard(page);
      await page.keyboard.press("r");
      await drawWithFinger(page, [100, 142], [250, 202]);
      await page.keyboard.press("v");
      await page.touchscreen.tap(100, 172);
      await expect(bar(page)).toBeVisible();
      await page.setViewportSize({ width: 844, height: 390 });
      await expect(bar(page)).toBeHidden();
      await page.setViewportSize({ width: 390, height: 844 });
      await expect(bar(page)).toBeVisible();
    });
  });

  test.describe("on a tablet", () => {
    test.use(TABLET);

    test("a finger or a pen keeps the shape tool (W-14), and a finger can select, move and delete", async ({ page }) => {
      await openBoard(page);
      await page.keyboard.press("r");
      await drawWithFinger(page, [200, 300], [400, 400]);
      await drawWithFinger(page, [200, 500], [400, 600]);
      await expectShapes(page, 2);
      await expect(bar(page)).toBeHidden();
      await page.keyboard.press("v");
      await page.touchscreen.tap(200, 350);
      await barButton(page, "Move").tap();
      await page.touchscreen.tap(500, 850);
      await expectInkAt(page, [400, 850]);
      await barButton(page, "Delete").tap();
      await expectShapes(page, 1);

      await page.keyboard.press("o");
      const pen = await openPen(page);
      await draw(pen, [[200, 700], [300, 750], [400, 800]]);
      await draw(pen, [[500, 700], [600, 750], [700, 800]]);
      expect(kindsOf(await expectShapes(page, 3))).toEqual(["rect", "ellipse", "ellipse"]);
    });

    test("a second finger cancels a shape and zooms instead", async ({ page }) => {
      await openBoard(page);
      await page.keyboard.press("r");
      const fingers = await openTouch(page);
      await fingers.down([300, 400]);
      await fingers.move([320, 420]);
      await fingers.down([320, 420], [500, 420]);
      await fingers.move([300, 420], [520, 420]);
      await fingers.up();
      await expectShapes(page, 0);
    });

    test("a second quick tap on a text writes in it, a late one does not (W-15)", async ({ page }) => {
      await openBoard(page);
      await page.keyboard.press("t");
      await page.touchscreen.tap(300, 400);
      await expect(editor(page)).toBeFocused();
      await page.keyboard.type("mass");
      await page.keyboard.press("Escape");
      await page.touchscreen.tap(310, 400);
      await page.waitForTimeout(600);
      await page.touchscreen.tap(310, 400);
      await expect(bar(page)).toBeVisible();
      await expect(editor(page)).toBeHidden();
      await page.touchscreen.tap(310, 400);
      await expect(editor(page)).toHaveValue("mass");
    });
  });
});
