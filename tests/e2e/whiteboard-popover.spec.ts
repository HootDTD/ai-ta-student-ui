import { expect, test, type Page } from "@playwright/test";
import { button, expectShapes, readLog } from "./support/composer";
import { resetMock } from "./support/mock";
import { between, draw, openPen, openTouch, type Point } from "./support/pointer";
import { boardMic } from "./support/voice";
import { colourAt } from "./support/work";
import { board, boxOf, drawWithFinger, drawWithMouse, editor, group, kindsOf, mouseHand, openBoard, TABLET } from "./support/whiteboard";

test.beforeEach(resetMock);

const PAPER: Point = [400, 500];

const expectUntouched = async (page: Page) => {
  await expect(editor(page)).toHaveCount(0);
  expect(await readLog(page)).toEqual([]);
};

const TOOLS = [
  { tool: "Pen", key: "p", popover: "More", expectUsed: async (page: Page) => expect(kindsOf(await expectShapes(page, 1))).toEqual(["ink"]) },
  { tool: "Rectangle", key: "r", popover: "Colour", expectUsed: async (page: Page) => expect(kindsOf(await expectShapes(page, 1))).toEqual(["rect"]) },
  { tool: "Text", key: "t", popover: "More", expectUsed: (page: Page) => expect(editor(page)).toBeFocused() },
];

const POINTERS = [
  { pointer: "mouse", device: {}, openHand: mouseHand },
  { pointer: "touch", device: TABLET, openHand: openTouch },
  { pointer: "pen", device: TABLET, openHand: openPen },
];

for (const { pointer, device, openHand } of POINTERS) {
  test.describe(`the ${pointer} press that closes a popover`, { tag: pointer === "mouse" ? [] : "@chromium-only" }, () => {
    test.use(device);
    for (const { tool, key, popover, expectUsed } of TOOLS) {
      test(`does nothing else with ${tool}, and the next one does`, async ({ page }) => {
        await openBoard(page);
        await page.keyboard.press(key);
        const hand = await openHand(page);

        await button(page, popover).click();
        await draw(hand, [PAPER]);
        await expect(group(page, popover)).toHaveCount(0);
        await expectUntouched(page);

        await button(page, popover).click();
        await draw(hand, between(PAPER, [600, 600], 5));
        await expect(group(page, popover)).toHaveCount(0);
        await expectUntouched(page);

        await draw(hand, [PAPER]);
        await expectUsed(page);
      });
    }
  });
}

test("closing the variants of a tool does not place its shape", async ({ page }) => {
  await openBoard(page);
  await page.keyboard.press("a");
  await button(page, "Arrow").click();
  await page.mouse.click(...PAPER);
  await expect(group(page, "Arrow")).toHaveCount(0);
  await expectUntouched(page);
  await page.mouse.click(...PAPER);
  expect(kindsOf(await expectShapes(page, 1))).toEqual(["arrow"]);
});

test("a press on another control only closes the popover, and the next one works it", async ({ page }) => {
  await openBoard(page);
  await button(page, "Colour").click();
  await button(page, "Cancel").click();
  await expect(group(page, "Colour")).toHaveCount(0);
  await expect(board(page)).toBeVisible();
  await button(page, "Cancel").click();
  await expect(board(page)).toBeHidden();
});

test("a key still presses a button when the closing press ended without a click", async ({ page }) => {
  await openBoard(page);
  await button(page, "Colour").click();
  await page.mouse.move(...PAPER);
  await page.mouse.down({ button: "right" });
  await page.mouse.up({ button: "right" });
  await expect(group(page, "Colour")).toHaveCount(0);
  await button(page, "Eraser").press("Enter");
  await expect(button(page, "Eraser")).toHaveAttribute("aria-pressed", "true");
  await page.keyboard.press("p");
  await drawWithMouse(page, PAPER, [600, 500]);
  await expectShapes(page, 1);
});

test.describe("keys while a popover is open", () => {
  for (const opening of ["keyboard", "mouse"] as const) {
    test(`move through More opened by ${opening} and leave the selected shape alone`, async ({ page }) => {
      await openBoard(page);
      await page.keyboard.press("r");
      await drawWithMouse(page, [500, 300], [700, 400]);
      await expect(button(page, "Select")).toHaveAttribute("aria-pressed", "true");
      const log = await readLog(page);
      if (opening === "mouse") await button(page, "More").click();
      else await button(page, "More").press("Enter");

      const more = group(page, "More");
      await expect(more).toBeVisible();
      for (const key of ["Delete", "p"]) await page.keyboard.press(key);
      await page.keyboard.press("ArrowDown");
      await expect(more.getByRole("button", { name: "Clear board" })).toBeFocused();
      await page.keyboard.press("ArrowDown");
      await expect(more.getByRole("button", { name: "Zoom to fit" })).toBeFocused();
      for (const key of ["Delete", "Backspace", "p"]) await page.keyboard.press(key);
      await page.keyboard.press("ArrowUp");
      await page.keyboard.press("ArrowUp");
      await expect(more.getByRole("button", { name: "Keyboard shortcuts" })).toBeFocused();
      await expect(more).toBeVisible();
      await expect(button(page, "Select")).toHaveAttribute("aria-pressed", "true");
      expect(await readLog(page)).toEqual(log);

      await page.keyboard.press("Escape");
      await expect(button(page, "More")).toBeFocused();
      await page.keyboard.press("Delete");
      await expectShapes(page, 0);
    });
  }

  test("move through the tool variants, the colours and the widths", async ({ page }) => {
    await openBoard(page);
    await page.keyboard.press("a");
    await button(page, "Arrow").press("Enter");
    await page.keyboard.press("ArrowUp");
    await expect(group(page, "Arrow").getByRole("button", { name: "Line" })).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(group(page, "Arrow")).toHaveCount(0);
    await expect(button(page, "Line")).toHaveAttribute("aria-pressed", "true");

    await button(page, "Colour").press("Enter");
    await page.keyboard.press("ArrowDown");
    await expect(button(page, "Ink")).toBeFocused();
    await page.keyboard.press("ArrowRight");
    await expect(button(page, "Grey")).toBeFocused();
    await page.keyboard.press("ArrowLeft");
    await page.keyboard.press("ArrowLeft");
    await expect(button(page, "Bold")).toBeFocused();
    await page.keyboard.press("ArrowLeft");
    await expect(button(page, "Medium")).toBeFocused();
    expect(await readLog(page)).toEqual([]);
  });

  test("take back a colour with undo", async ({ page }) => {
    await openBoard(page);
    await page.keyboard.press("r");
    await drawWithMouse(page, [500, 300], [700, 400]);
    await button(page, "Colour").click();
    await button(page, "Red").click();
    expect(await expectShapes(page, 1)).toMatchObject([{ color: "red" }]);
    await page.keyboard.press("Control+z");
    expect(await expectShapes(page, 1)).toMatchObject([{ color: "ink" }]);
    await expect(group(page, "Colour").first()).toBeVisible();
  });
});

test("the colours cover Talk together with its outline", async ({ page }) => {
  await openBoard(page);
  const talk = await boxOf(boardMic(page));
  const below = [talk.x + talk.width / 2, talk.y + talk.height] as const;
  const paper = await colourAt(page.locator("body"), [below[0], below[1] + 4]);
  expect(await colourAt(page.locator("body"), below)).not.toEqual(paper);
  await button(page, "Colour").click();
  await expect(group(page, "Colour").first()).toHaveCSS("opacity", "1");
  expect(await colourAt(page.locator("body"), below)).toEqual(paper);
});

test.describe("two fingers", () => {
  test.use(TABLET);
  test("that close a popover leave no ink, and one finger then draws", async ({ page }) => {
    await openBoard(page);
    await button(page, "More").click();
    const fingers = await openTouch(page);
    await fingers.down(PAPER);
    await fingers.down(PAPER, [600, 500]);
    await fingers.move([380, 480], [620, 520]);
    await fingers.up();
    await expect(group(page, "More")).toHaveCount(0);
    await expectUntouched(page);
    await drawWithFinger(page, PAPER, [600, 500]);
    await expectShapes(page, 1);
  });
});
