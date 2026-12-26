import { test } from "@playwright/test";
import { button, tile } from "./support/composer";
import { resetMock } from "./support/mock";
import { boardReady, boxOf, canvas, closeWith, drawWithMouse, expectInkAt, expectPaperAt, openBoard, strip, TABLET } from "./support/whiteboard";
import { boardMic } from "./support/voice";

test.beforeEach(resetMock);

for (const { name, device } of [
  { name: "1440x900 with a mouse", device: {} },
  { name: "820x1180 with touch", device: TABLET },
]) {
  test.describe(name, () => {
    test.use(device);
    test("a reopened sketch and Zoom to fit show the whole drawing clear of the controls", async ({ page, hasTouch }) => {
      await openBoard(page);
      const paper = await boxOf(canvas(page));
      const left = paper.x + 60;
      await drawWithMouse(page, [left, paper.y + 6], [left, paper.y + paper.height - 6]);
      await closeWith(page, "Done");
      await tile(page).click();
      await boardReady(page);

      const middle = paper.x + paper.width / 2;
      const lowest = (await boxOf(hasTouch ? strip(page) : boardMic(page))).y - 8 - 24;
      const expectClear = async () => {
        await expectInkAt(page, [middle, lowest - 4]);
        await expectPaperAt(page, [middle, lowest + 8]);
      };
      await expectClear();
      await page.keyboard.press("Control+=");
      await button(page, "More").click();
      await button(page, "Zoom to fit").click();
      await expectClear();
    });
  });
}
