import { expect, test, type Locator, type Page } from "@playwright/test";
import { button, expectShapes, send, sketchButton } from "../support/composer";
import { resetMock } from "../support/mock";
import { signIn } from "../support/signIn";
import { board, boardReady, onlyBox } from "../support/whiteboard";
import { requestOf } from "../support/work";
import { expectAnswered, onEachDevice } from "./student";

test.beforeEach(resetMock);

/** The focused control, something in it, or the frame it fills shows where focus is. */
const expectMark = (page: Page) => expect.poll(() => page.evaluate(() => {
  const focused = document.activeElement;
  if (focused === null) return "nothing has focus";
  if (focused.matches(".composer__input")) return getComputedStyle(focused.closest(".composer")!).borderColor === getComputedStyle(focused).color ? "marked" : "the composer is not marked";
  const hasRing = [focused, ...focused.querySelectorAll("*")].some((element) => {
    const { outlineStyle, outlineWidth } = getComputedStyle(element);
    return outlineStyle === "solid" && outlineWidth === "2px";
  });
  return hasRing ? "marked" : focused.outerHTML.slice(0, 200);
})).toBe("marked");

async function tabTo(page: Page, target: Locator) {
  for (let stop = 0; stop < 60; stop += 1) {
    await page.keyboard.press("Tab");
    if ((await page.locator(":focus").count()) === 0) continue;
    await expectMark(page);
    if (await target.evaluate((element) => element === document.activeElement)) return;
  }
  throw new Error("Tab does not reach the control");
}

onEachDevice(() => {
  test("A-4, A-2: the keyboard alone draws, moves, attaches and sends, with a mark at every stop", async ({ page }) => {
    await signIn(page);
    await tabTo(page, sketchButton(page));
    await page.keyboard.press("Enter");
    await boardReady(page);
    await page.keyboard.press("r");
    await page.keyboard.press("Enter");
    const { x, y } = await onlyBox(page);
    await page.keyboard.press("Shift+ArrowRight");
    await expect.poll(() => onlyBox(page)).toMatchObject({ x: x + 10, y });
    await tabTo(page, button(page, "Done"));
    await page.keyboard.press("Enter");
    await expect(board(page)).toBeHidden();
    await expectShapes(page, 1);
    await tabTo(page, send(page));
    expect(await requestOf(page, () => page.keyboard.press("Enter"))).toMatchObject({ question: "", work: { ink: [{ kind: "rect" }] } });
    await expectAnswered(page);
  });
});
