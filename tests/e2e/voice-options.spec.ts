import { expect, test, type Page } from "@playwright/test";
import { expectShapes } from "./support/composer";
import { resetMock } from "./support/mock";
import { boardMic, expectReleased, fakeMicrophone, listen, openHome } from "./support/voice";
import { board, boxOf, canvas, openSketch, TABLET } from "./support/whiteboard";

test.use({ launchOptions: fakeMicrophone("tone-bursts.wav") });
test.beforeEach(resetMock);

const turnOff = (page: Page) => board(page).getByRole("button", { name: "Turn off voice" });

for (const { hand, use, press } of [
  { hand: "a mouse", use: {}, press: (page: Page, name: string) => board(page).getByRole("button", { name }).click() },
  { hand: "a finger", use: TABLET, press: (page: Page, name: string) => board(page).getByRole("button", { name }).tap() },
]) {
  test.describe(`Voice options on the board with ${hand} (V-22)`, () => {
    test.use(use);

    test("stay open and turn voice off", async ({ page }) => {
      await openHome(page);
      await listen(page);
      await openSketch(page);
      await press(page, "Voice options");
      await page.waitForTimeout(500);
      await expect(turnOff(page)).toBeVisible();
      await press(page, "Turn off voice");
      await expectReleased(page);
      await expect(turnOff(page)).toHaveCount(0);
      await expect(boardMic(page)).toBeFocused();
      await expect(boardMic(page)).toHaveAccessibleName("Talk");
      await expect(board(page)).toBeVisible();
    });

    test("close on a press outside, which goes to the canvas and leaves no ink", async ({ page }) => {
      await openHome(page);
      await listen(page);
      await openSketch(page);
      await press(page, "Voice options");
      await expect(turnOff(page)).toBeVisible();
      const { width, height } = await boxOf(canvas(page));
      const at = [width / 2, height / 2] as const;
      await (hand === "a mouse" ? page.mouse.click(...at) : page.touchscreen.tap(...at));
      await expect(turnOff(page)).toHaveCount(0);
      await expect(canvas(page)).toBeFocused();
      await expectShapes(page, 0);
    });
  });
}
