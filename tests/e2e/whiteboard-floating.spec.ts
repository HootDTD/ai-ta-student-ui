import { expect, test, type Locator, type Page } from "@playwright/test";
import { button, expectShapes } from "./support/composer";
import { resetMock } from "./support/mock";
import { between, draw, openPen, openTouch, type Point } from "./support/pointer";
import { boardMic, fakeMicrophone, openHome, transcript } from "./support/voice";
import { boxOf, centerOf, drawWithFinger, mouseHand, openBoard, openBoardInNewTab, openSketch, strip, TABLET } from "./support/whiteboard";

test.use({ launchOptions: fakeMicrophone("tone-bursts.wav") });
test.beforeEach(resetMock);

const hitAt = (page: Page, [x, y]: Point) =>
  page.evaluate((at) => document.elementFromPoint(at.x, at.y)?.closest("[aria-label]")?.getAttribute("aria-label"), { x, y });

const expectOpacity = (locator: Locator, opacity: string) =>
  expect(locator.locator("xpath=..")).toHaveCSS("opacity", opacity);

test.describe("pencil mode (W-22)", () => {
  test.use(TABLET);

  test("the first pen contact says so for 4 seconds, once", async ({ page }) => {
    await openBoard(page);
    const chip = page.getByText("Drawing with pencil only");
    await draw(await openPen(page), between([300, 400], [500, 400], 5));
    await expect(chip).toBeVisible();
    await page.waitForTimeout(3_000);
    await expect(chip).toBeVisible();
    await expect(chip).toBeHidden({ timeout: 2_000 });
    const tab = await openBoardInNewTab(page);
    await draw(await openPen(tab), between([300, 400], [500, 400], 5));
    await expectShapes(tab, 1);
    await expect(chip).toBeHidden();
  });

  for (const [width, height] of [[1024, 1366], [820, 1180], [390, 844]]) {
    test(`the notice comes below the speech controls and moves none of them, ${width} px`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await openHome(page);
      await openSketch(page);
      const pen = await openPen(page);
      await boardMic(page).tap();
      await button(page, "Use voice").tap();
      await expect(transcript(page)).toContainText("Start talking.");
      const before = [await boxOf(transcript(page)), await boxOf(boardMic(page))];
      await draw(pen, between([100, 500], [300, 500], 5));
      const chip = page.getByText("Drawing with pencil only");
      await expect(chip).toBeVisible();
      expect([await boxOf(transcript(page)), await boxOf(boardMic(page))]).toEqual(before);
      expect((await boxOf(chip)).y).toBeGreaterThan(before[1].y + before[1].height);
    });
  }

  test("the notice keeps its first line off the edge when it wraps", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 568 });
    await openBoard(page);
    await draw(await openPen(page), between([100, 300], [200, 300], 5));
    const line = page.getByText("Drawing with pencil only");
    const [text, action, note] = await Promise.all([line, button(page, "Use finger too"), line.locator("..")].map(boxOf));
    expect(action.y).toBeGreaterThanOrEqual(text.y + text.height);
    const padding = await line.evaluate((element) => parseFloat(getComputedStyle(element).paddingTop));
    expect(text.y - note.y + padding).toBeGreaterThanOrEqual(8);
  });

  test("the first pen contact keeps finger ink that was moved or recoloured a moment before (W-7, W-21)", async ({ page }) => {
    await openBoard(page);
    await drawWithFinger(page, [300, 400], [500, 400]);
    await drawWithFinger(page, [300, 600], [500, 600]);
    await page.waitForTimeout(500);
    const pen = await openPen(page);
    await button(page, "Select").tap();
    await drawWithFinger(page, [400, 600], [400, 700]);
    await button(page, "Colour").tap();
    await button(page, "Amber").tap();
    await page.keyboard.press("Escape");
    await page.keyboard.press("p");
    await draw(pen, between([300, 850], [500, 850], 5));
    const [, moved] = await expectShapes(page, 3);
    expect(moved).toMatchObject({ color: "amber", input: "touch" });
  });

  test("Use finger too lets a finger draw, and More can turn it off again", async ({ page }) => {
    await openBoard(page);
    await draw(await openPen(page), between([300, 400], [500, 400], 5));
    await page.waitForTimeout(300);
    await button(page, "Use finger too").tap();
    await expect(page.getByText("Drawing with pencil only")).toBeHidden();
    await drawWithFinger(page, [300, 600], [500, 600]);
    await expectShapes(page, 2);

    await button(page, "More").tap();
    const finger = page.getByRole("switch", { name: "Draw with finger" });
    await expect(finger).toBeChecked();
    await finger.tap();
    await expect(finger).not.toBeChecked();
    await drawWithFinger(page, [300, 800], [500, 800]);
    await draw(await openPen(page), between([300, 500], [500, 500], 5));
    await expectShapes(page, 3);
  });
});

test.describe("floating controls during a stroke (W-23)", () => {
  test("take no input, dim only within 32 px and come back 600 ms after the stroke", async ({ page }) => {
    await openBoard(page);
    const undo = await centerOf(button(page, "Undo"));
    const { y } = await boxOf(strip(page));
    const chip = button(page, "100%, zoom to fit").locator("..");
    const hand = mouseHand(page);
    await hand.down([720, 300]);
    await hand.move([720, y - 40]);
    await expect.poll(() => hitAt(page, undo)).toBe("Drawing area");
    await expectOpacity(strip(page), "1");
    await hand.move([720, y - 30]);
    await expectOpacity(strip(page), "0.4");
    await expect(chip).toHaveCSS("opacity", "1");
    await hand.move([720, y + 30]);

    const watch = await strip(page).locator("xpath=..").evaluateHandle((control) => ({
      restored: new Promise<number>((resolve) => {
        let lifted = 0;
        document.addEventListener("pointerup", ({ timeStamp }) => { lifted = timeStamp; }, { once: true });
        new MutationObserver(() => {
          if (!control.hasAttribute("data-dimmed")) resolve(performance.now() - lifted);
        }).observe(control, { attributes: true });
      }),
    }));
    await hand.up();
    await expect.poll(() => hitAt(page, undo)).toBe("Undo");
    const waited = await watch.evaluate(({ restored }) => restored);
    expect(waited).toBeGreaterThanOrEqual(595);
    expect(waited).toBeLessThan(1_000);
    await expectOpacity(strip(page), "1");
  });

  test.describe("on a tablet", () => {
    test.use(TABLET);
    test("ignore touch, but not the pen, for 300 ms after a pen stroke", async ({ page }) => {
      await openBoard(page);
      const [pen, palm] = [await openPen(page), await openTouch(page)];
      await draw(pen, between([300, 400], [500, 400], 5));
      await draw(pen, between([300, 500], [500, 500], 5));
      await expectShapes(page, 2);
      const undo = await centerOf(button(page, "Undo"));
      await draw(pen, between([300, 600], [500, 600], 5));
      await palm.down(undo);
      await palm.up();
      await page.waitForTimeout(300);
      await expectShapes(page, 3);
      await palm.down(undo);
      await palm.up();
      await expectShapes(page, 2);
      await draw(pen, between([300, 600], [500, 600], 5));
      await draw(pen, [undo]);
      await expectShapes(page, 2);
    });
  });
});
