import { expect, test, type Page } from "@playwright/test";
import { button, expectShapes, sketchButton, tile } from "./support/composer";
import { resetMock } from "./support/mock";
import { signIn } from "./support/signIn";
import { board, canvas, drawWithMouse, expectInkAt, FITTED, mouseHand, openBoard } from "./support/whiteboard";

test.beforeEach(resetMock);

test("a Safari trackpad pinch zooms about the pointer (W-19)", async ({ page }) => {
  await openBoard(page);
  await drawWithMouse(page, [600, 400], [700, 400]);
  for (const [type, scale] of [["gesturestart", 1], ["gesturechange", 1.5], ["gesturechange", 2]] as const) {
    await canvas(page).evaluate((element, gesture) => {
      const event = new Event(gesture.type, { bubbles: true, cancelable: true });
      element.dispatchEvent(Object.assign(event, { scale: gesture.scale, clientX: 600, clientY: 400 }));
    }, { type, scale });
  }
  await expectInkAt(page, [780, 400]);
});

test.describe("the focus ring of the drawing area (A-2)", () => {
  const expectRing = (page: Page, style: string) => expect(canvas(page)).toHaveCSS("outline-style", style);

  test("shows when the board is opened from the keyboard and goes once the student draws", async ({ page }) => {
    await signIn(page);
    await sketchButton(page).press("Enter");
    await expect(canvas(page)).toBeFocused();
    await expectRing(page, "solid");
    await drawWithMouse(page, [500, 400], [700, 400]);
    await page.keyboard.press("p");
    await expectRing(page, "none");
  });

  test("stays hidden for keys after a mouse open and shows when Tab reaches it", async ({ page }) => {
    await signIn(page);
    await sketchButton(page).click();
    await expect(canvas(page)).toBeFocused();
    await page.keyboard.press("p");
    await expectRing(page, "none");
    await page.keyboard.press("Shift+Tab");
    await expect(canvas(page)).not.toBeFocused();
    await page.keyboard.press("Tab");
    await expect(canvas(page)).toBeFocused();
    await expectRing(page, "solid");
  });
});

test.describe("closing", () => {
  test("Done waits for something to be drawn, then attaches the sketch", async ({ page }) => {
    await openBoard(page);
    await expect(button(page, "Done")).toHaveAttribute("aria-disabled", "true");
    await button(page, "Done").click({ force: true });
    await expect(board(page)).toBeVisible();
    await drawWithMouse(page, [500, 400], [700, 400]);
    await button(page, "Done").click();
    await expect(board(page)).toBeHidden();
    await expect(tile(page).locator("img")).toHaveJSProperty("complete", true);
    await expectShapes(page, 1);

    await sketchButton(page).click();
    await expect(button(page, "Update")).toHaveAttribute("aria-disabled", "false");
    await expectInkAt(page, FITTED);
  });

  test("Cancel and Back keep a stroke that was still being drawn", async ({ page }) => {
    await openBoard(page);
    const hand = mouseHand(page);
    await hand.down([500, 400]);
    await hand.move([700, 400]);
    await page.goBack();
    await expect(board(page)).toBeHidden();
    await expectShapes(page, 1);
    await hand.up();
    await sketchButton(page).click();
    await button(page, "Cancel").click();
    await expect(board(page)).toBeHidden();
    await expectShapes(page, 1);
  });

  const failPictures = (page: Page, count: number) =>
    page.addInitScript((failures) => {
      const { toDataURL } = HTMLCanvasElement.prototype;
      let failed = 0;
      HTMLCanvasElement.prototype.toDataURL = function fail(...args) {
        if (failed === failures) return toDataURL.apply(this, args);
        failed += 1;
        return "data:,";
      };
    }, count);
  const failure = (page: Page) => board(page).getByRole("alert");

  test("a picture that cannot be made is said so and the drawing stays", async ({ page }) => {
    await failPictures(page, 1);
    await openBoard(page);
    await drawWithMouse(page, [500, 400], [700, 400]);
    await button(page, "Done").click();
    await expect(failure(page)).toContainText("could not be turned into a picture");
    await button(page, "Done").click();
    await expect(board(page)).toBeHidden();
    await expectShapes(page, 1);
  });

  test("the notice about the picture goes when dismissed and when the board changes", async ({ page }) => {
    await failPictures(page, 3);
    await openBoard(page);
    await drawWithMouse(page, [500, 400], [700, 400]);
    await button(page, "Done").click();
    await button(page, "Dismiss").press("Enter");
    await expect(failure(page)).toBeHidden();
    await expect(canvas(page)).toBeFocused();

    await button(page, "Done").click();
    await expect(failure(page)).toBeVisible();
    await drawWithMouse(page, [500, 600], [700, 600]);
    await expect(failure(page)).toBeHidden();

    await button(page, "Done").click();
    await expect(failure(page)).toBeVisible();
    await button(page, "Undo").click();
    await expect(failure(page)).toBeHidden();
  });
});
