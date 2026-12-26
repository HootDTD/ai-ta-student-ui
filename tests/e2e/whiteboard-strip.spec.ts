import { expect, test, type Page } from "@playwright/test";
import { button, expectShapes, readLog, seedDraft } from "./support/composer";
import { resetMock } from "./support/mock";
import { FORTY_SHAPES } from "./support/shapes";
import { boxOf, canvas, drawWithMouse, group, openBoard, openBoardInNewTab, strip } from "./support/whiteboard";

test.beforeEach(resetMock);

const lockOn = (page: Page, tool: string) => button(page, tool).locator(".lucide-lock");

test.describe("the tool strip", () => {
  test("a tool pressed with the pointer draws at once, and its arrow keys leave the selection alone", async ({ page }) => {
    await openBoard(page);
    await button(page, "Rectangle").click();
    await expect(canvas(page)).toBeFocused();
    await drawWithMouse(page, [500, 300], [700, 400]);
    await expect(button(page, "Select")).toHaveAttribute("aria-pressed", "true");
    await button(page, "Select").press("ArrowRight");
    await expect(button(page, "Pen")).toBeFocused();
    expect((await readLog(page)).map(({ op }) => op)).toEqual(["add"]);
  });

  test("keys work right after a tool is pressed with the pointer (W-10)", async ({ page }) => {
    await openBoard(page);
    await button(page, "Eraser").click();
    await page.keyboard.press("o");
    await expect(button(page, "Ellipse")).toHaveAttribute("aria-pressed", "true");
  });

  test("a locked tool stays until Escape unlocks it, and the lock is remembered (W-7, W-14)", async ({ page }) => {
    await openBoard(page);
    await button(page, "More").click();
    await page.getByRole("switch", { name: "Keep tool after drawing" }).click();
    const tab = await openBoardInNewTab(page);
    await button(tab, "Rectangle").click();
    await drawWithMouse(tab, [500, 300], [600, 400]);
    await drawWithMouse(tab, [700, 300], [800, 400]);
    await expectShapes(tab, 2);
    await expect(lockOn(tab, "Rectangle")).toBeVisible();
    await button(tab, "Text").click();
    await expect(lockOn(tab, "Text")).toBeVisible();
    await button(tab, "Rectangle").click();
    await tab.keyboard.press("Escape");
    await expect(lockOn(tab, "Rectangle")).toHaveCount(0);
    await expect(button(tab, "Rectangle")).toHaveAttribute("aria-pressed", "true");
    await tab.keyboard.press("Escape");
    await expect(button(tab, "Select")).toHaveAttribute("aria-pressed", "true");
  });

  test("is one tab stop with arrow keys, and marks the active tool (A-3)", async ({ page }) => {
    await openBoard(page);
    await expect(canvas(page)).toBeFocused();
    await button(page, "Pen").focus();
    await page.keyboard.press("ArrowRight");
    await expect(button(page, "Eraser")).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(button(page, "Eraser")).toHaveAttribute("aria-pressed", "true");
    await expect(button(page, "Pen")).toHaveAttribute("aria-pressed", "false");
    await expect(button(page, "Eraser")).toBeFocused();
    await page.keyboard.press("End");
    await expect(button(page, "Redo")).toBeFocused();
    await page.keyboard.press("ArrowRight");
    await expect(button(page, "Select")).toBeFocused();
    await page.keyboard.press("ArrowLeft");
    await expect(button(page, "Redo")).toBeFocused();
    await expect(strip(page).locator('button[tabindex="0"]')).toHaveCount(1);
    await page.keyboard.press("Shift+Tab");
    await expect(strip(page).locator(":focus")).toHaveCount(0);
    await page.keyboard.press("Tab");
    await expect(button(page, "Redo")).toBeFocused();
  });

  for (const { platform, titles } of [
    { platform: "Linux x86_64", titles: { Undo: "Undo (Ctrl Z)", Redo: "Redo (Shift Ctrl Z)", Duplicate: "Duplicate (Ctrl D)", Delete: "Delete (Backspace)" } },
    { platform: "MacIntel", titles: { Undo: "Undo (⌘ Z)", Redo: "Redo (⇧ ⌘ Z)", Duplicate: "Duplicate (⌘ D)", Delete: "Delete (Backspace)" } },
  ]) {
    test(`tooltips teach the editing keys of ${platform}`, async ({ page }) => {
      await page.addInitScript((value) => Object.defineProperty(navigator, "platform", { value }), platform);
      await openBoard(page);
      await page.keyboard.press("r");
      await drawWithMouse(page, [500, 300], [700, 400]);
      for (const [name, title] of Object.entries(titles)) await expect(button(page, name)).toHaveAttribute("title", title);
    });
  }

  test("a second press on Select or Arrow offers the other tool, by pointer or keyboard", async ({ page }) => {
    await openBoard(page);
    await button(page, "Arrow").click();
    await expect(group(page, "Arrow")).toBeHidden();
    await button(page, "Arrow").click();
    await group(page, "Arrow").getByRole("button", { name: "Line" }).click();
    await expect(group(page, "Arrow")).toHaveCount(0);
    await expect(button(page, "Line")).toHaveAttribute("aria-pressed", "true");
    await expect(canvas(page)).toBeFocused();

    await button(page, "Select").press("Enter");
    await expect(button(page, "Arrow")).toHaveAttribute("aria-pressed", "false");
    await page.keyboard.press("Enter");
    await page.keyboard.press("Tab");
    await page.keyboard.press("Tab");
    await page.keyboard.press("Enter");
    await expect(group(page, "Select")).toHaveCount(0);
    await expect(button(page, "Hand")).toHaveAttribute("aria-pressed", "true");
    await expect(button(page, "Hand")).toBeFocused();
  });

  test("the colour popover names every colour and width, and the stroke after closing it uses them (W-18)", async ({ page }) => {
    await openBoard(page);
    await button(page, "Colour").click();
    const popover = group(page, "Colour").first();
    for (const name of ["Ink", "Grey", "Blue", "Red", "Green", "Amber", "Violet", "Fine", "Medium", "Bold"]) {
      await expect(button(page, name)).toHaveAttribute("title", name);
      await expect(button(page, name)).toHaveAttribute("aria-pressed", String(name === "Ink" || name === "Medium"));
    }
    const widths = await group(page, "Width").locator("path").evaluateAll((paths) => paths.map((path) => path.getAttribute("stroke-width")));
    expect(widths).toEqual(["2", "3.5", "6"]);
    await button(page, "Blue").click();
    await button(page, "Bold").click();
    await expect(button(page, "Blue")).toHaveAttribute("aria-pressed", "true");
    await drawWithMouse(page, [500, 400], [700, 400]);
    await expect(popover).toBeHidden();
    await expectShapes(page, 0);
    await drawWithMouse(page, [500, 400], [700, 400]);
    const [shape] = await expectShapes(page, 1);
    expect(shape).toMatchObject({ color: "blue", width: "bold" });
  });

  test("a colour or a width restyles the selection as one undo step each (W-18)", async ({ page }) => {
    await openBoard(page);
    await button(page, "Rectangle").click();
    await drawWithMouse(page, [500, 300], [700, 400]);
    await button(page, "Colour").click();
    await button(page, "Red").click();
    await button(page, "Bold").click();
    expect(await expectShapes(page, 1)).toMatchObject([{ color: "red", width: "bold" }]);
    await page.keyboard.press("Escape");
    await button(page, "Undo").click();
    expect(await expectShapes(page, 1)).toMatchObject([{ color: "red", width: "medium" }]);
    await button(page, "Undo").click();
    expect(await expectShapes(page, 1)).toMatchObject([{ color: "ink", width: "medium" }]);
  });

  test("the colour popover shows the selection's own style, 8 px above the strip (W-18)", async ({ page }) => {
    await seedDraft(page, FORTY_SHAPES);
    await openBoard(page);
    await page.keyboard.press("Control+a");
    await button(page, "Colour").press("Enter");
    const checked = group(page, "Colour").first().locator("[aria-pressed=true]");
    await expect(button(page, "Ink")).toBeVisible();
    await expect(checked).toHaveCount(0);
    await button(page, "Blue").click();
    await expect(checked).toHaveCount(1);
    await expect(button(page, "Blue")).toHaveAttribute("aria-pressed", "true");
    const [popover, tools] = [await boxOf(group(page, "Colour").first()), await boxOf(strip(page))];
    expect(tools.y - popover.y - popover.height).toBeCloseTo(8, 0);
  });
});

test.describe("at 320 px, the width WCAG reflow asks for", () => {
  test.use({ viewport: { width: 320, height: 568 }, hasTouch: true, isMobile: true });
  test("six tools fit inside the strip and the colours form rows of four (W-30)", async ({ page }) => {
    await openBoard(page);
    const tools = await boxOf(strip(page));
    const [first, last] = [await boxOf(button(page, "Select")), await boxOf(button(page, "Colour"))];
    expect([first.x - tools.x, tools.x + tools.width - last.x - last.width]).toEqual([6, 6]);
    expect(tools.x).toBeGreaterThanOrEqual(8);
    expect(tools.x + tools.width).toBeLessThanOrEqual(312);
    await button(page, "Colour").click();
    await expect(group(page, "Colour").first()).toHaveCSS("transform", "none");
    const [red, green] = [await boxOf(button(page, "Red")), await boxOf(button(page, "Green"))];
    expect(red.y).toBeLessThan(green.y);
    expect((await boxOf(button(page, "Violet"))).y).toBe(green.y);
  });
});

test.describe("below 560 px", () => {
  test.use({ viewport: { width: 507, height: 1180 } });
  test("the shapes share one button and Undo and Redo move to the top bar (W-30)", async ({ page }) => {
    await openBoard(page);
    await expect(strip(page).getByRole("button")).toHaveCount(6);
    expect((await boxOf(button(page, "Undo"))).y).toBeLessThan(56);
    await button(page, "Shapes").click();
    await expect(group(page, "Shapes").getByRole("button")).toHaveText(["RectangleR", "EllipseO", "ArrowA", "LineL"]);
    await group(page, "Shapes").getByRole("button", { name: "Ellipse" }).click();
    await expect(button(page, "Shapes, Ellipse")).toHaveAttribute("aria-pressed", "true");
    await page.keyboard.press("p");
    await expect(button(page, "Shapes")).toHaveAttribute("aria-pressed", "false");
  });
});
