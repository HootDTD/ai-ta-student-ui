import { expect, test } from "@playwright/test";
import { button, expectShapes, readLog } from "./support/composer";
import { resetMock } from "./support/mock";
import {
  board, boxOf, canvas, drawWithMouse, editor, expectInkAt, expectPaperAt, inkRight, openBoard, panel, rectOf, strip, writeText,
} from "./support/whiteboard";

test.beforeEach(resetMock);

test.describe("text (W-15)", () => {
  test("is written in place, kept by a click away, and opened again", async ({ page }) => {
    await openBoard(page);
    await writeText(page, [500, 300], "F = ma");
    await expect(editor(page)).toHaveCSS("font-size", "20px");
    expect(await readLog(page)).toEqual([]);
    await page.mouse.click(900, 600);
    await expect(editor(page)).toBeHidden();
    expect(await expectShapes(page, 1)).toMatchObject([{ kind: "text", text: "F = ma", size: 20, h: 24 }]);

    await page.mouse.dblclick(520, 300);
    await expect(editor(page)).toHaveValue("F = ma");
    await page.keyboard.type("g");
    await page.keyboard.press("Escape");
    expect(await expectShapes(page, 1)).toMatchObject([{ text: "F = mag" }]);

    await expect(canvas(page)).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(editor(page)).toHaveValue("F = mag");
    await editor(page).fill("");
    await page.keyboard.press("Escape");
    await expectShapes(page, 0);
  });

  test("a field opened with the pointer gives focus back without framing the drawing", async ({ page }) => {
    await openBoard(page);
    await writeText(page, [500, 300], "F = ma");
    await page.keyboard.press("Escape");
    await expect(canvas(page)).toBeFocused();
    await expect(canvas(page)).toHaveCSS("outline-style", "none");
    await page.keyboard.press("Tab");
    await page.keyboard.press("Shift+Tab");
    await expect(canvas(page)).toBeFocused();
    await expect(canvas(page)).toHaveCSS("outline-style", "solid");
  });

  test("the letters stay where they were written", async ({ page }) => {
    await openBoard(page);
    await expect(panel(page)).toHaveCSS("opacity", "1");
    await writeText(page, [500, 300], "Fg = ma");
    const letters = () => page.screenshot({ clip: { x: 500, y: 291, width: 70, height: 18 }, caret: "hide" });
    const written = await letters();
    await page.keyboard.press("Escape");
    await page.keyboard.press("Escape");
    await expect.poll(async () => (await letters()).equals(written)).toBe(true);
  });

  test("leaves nothing behind when it is empty", async ({ page }) => {
    await openBoard(page);
    await writeText(page, [500, 300], "  ");
    await page.keyboard.press("Escape");
    await expect(editor(page)).toBeHidden();
    expect(await readLog(page)).toEqual([]);
  });

  test("letters write instead of switching tools, at a size iOS does not zoom", async ({ page }) => {
    await openBoard(page);
    await page.keyboard.press("Control+-");
    await page.keyboard.press("Control+-");
    await writeText(page, [500, 300], "rope");
    await expect(editor(page)).toHaveCSS("font-size", "16px");
    await page.keyboard.press("Escape");
    expect(await expectShapes(page, 1)).toMatchObject([{ text: "rope", size: 20 }]);
  });

  test("is content for Done as soon as a letter is typed (W-3)", async ({ page }) => {
    await openBoard(page);
    await writeText(page, [500, 300], " ");
    await expect(button(page, "Done")).toHaveAttribute("aria-disabled", "true");
    await page.keyboard.type("v");
    await expect(button(page, "Done")).toHaveAttribute("aria-disabled", "false");
  });

  test("three lines typed just above the tool strip stay at least 24 px clear of it", async ({ page }) => {
    await openBoard(page);
    const { x, y: top } = await boxOf(strip(page));
    await writeText(page, [x + 20, top - 40], "a\nb\nc");
    await expect.poll(async () => {
      const { y, height } = await boxOf(editor(page));
      return top - y - height;
    }).toBeGreaterThanOrEqual(24);
  });

  test("a line that ran past the edge is shown whole once it is written", async ({ page }) => {
    await openBoard(page);
    const { x, width } = await boxOf(canvas(page));
    await writeText(page, [x + width - 60, 300], "the net force is mass times acceleration");
    await page.keyboard.press("Escape");
    const [written] = await expectShapes(page, 1);
    await expect.poll(() => inkRight(page)).toBeCloseTo(width - 16, -1);
    expect(rectOf(written).w).toBeLessThan(width - 32);
    await expect(button(page, "100%, zoom to fit")).toBeVisible();
  });

  test.describe("on a phone", () => {
    test.use({ viewport: { width: 390, height: 844 } });
    test("a long line keeps the caret in view and never moves the controls", async ({ page }) => {
      await openBoard(page);
      const cancel = await boxOf(button(page, "Cancel"));
      const field = () => boxOf(editor(page));
      await writeText(page, [200, 300], "the net force is mass times acceleration");
      await expect.poll(async () => {
        const { x, width } = await field();
        return x + width;
      }).toBeCloseTo(372, 0);
      await page.keyboard.press("Home");
      await expect.poll(async () => (await field()).x).toBeCloseTo(18, 0);
      const scrolled = await board(page).evaluate((dialog) =>
        [dialog, ...dialog.querySelectorAll("*")].filter(({ scrollLeft }) => scrollLeft !== 0).length);
      expect(scrolled).toBe(0);
      expect(await boxOf(button(page, "Cancel"))).toEqual(cancel);
      await page.keyboard.press("Escape");
      await expect.poll(() => inkRight(page)).toBeCloseTo(390 - 24, -1);
    });
  });

  test("stays above the on-screen keyboard and the board returns afterwards", async ({ page }) => {
    await page.addInitScript(() => {
      const keyboard = Object.assign(new EventTarget(), { width: 1_440, height: 900, offsetTop: 0, scale: 1 });
      Object.defineProperty(window, "visualViewport", { value: keyboard });
      window.addEventListener("test-keyboard", () => {
        keyboard.height = 500;
        keyboard.dispatchEvent(new Event("resize"));
      });
    });
    await openBoard(page);
    await drawWithMouse(page, [300, 700], [400, 700]);
    await expectInkAt(page, [350, 700]);
    await writeText(page, [600, 700], "v");
    await page.evaluate(() => window.dispatchEvent(new Event("test-keyboard")));
    const bottom = async () => {
      const box = await editor(page).boundingBox();
      return box === null ? null : box.y + box.height;
    };
    await expect.poll(bottom).toBeCloseTo(476, 0);
    await page.keyboard.press("Enter");
    await expect.poll(bottom).toBeCloseTo(476, 0);
    await expectPaperAt(page, [350, 700]);
    await page.keyboard.press("Escape");
    await expectInkAt(page, [350, 700]);
  });
});
