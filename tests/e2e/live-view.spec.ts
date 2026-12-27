import { expect, test, type Page } from "@playwright/test";
import { button } from "./support/composer";
import { answerLive, chip, follow, followBoard, HINT, hint, outline } from "./support/live";
import { resetMock } from "./support/mock";
import type { Point } from "./support/pointer";
import { signIn } from "./support/signIn";
import { boxOf, canvas, drawWithMouse, expectInkAt, expectPaperAt, openSketch } from "./support/whiteboard";

test.beforeEach(resetMock);

const OUTLINE_PX = 10;

async function expectOutlineOnPaper(page: Page): Promise<Point> {
  await expect(outline(page)).toBeVisible();
  const [paper, { x, y, width, height }] = [await boxOf(canvas(page)), await boxOf(outline(page))];
  expect(x - OUTLINE_PX).toBeGreaterThanOrEqual(paper.x);
  expect(y - OUTLINE_PX).toBeGreaterThanOrEqual(paper.y);
  expect(x + width + OUTLINE_PX).toBeLessThanOrEqual(paper.x + paper.width);
  expect(y + height + OUTLINE_PX).toBeLessThanOrEqual(paper.y + paper.height);
  return [x + width / 2, y + height / 2];
}

const answerAbout = (page: Page, targets: number[]) => answerLive(page, ({ work }) => {
  const target = targets.shift();
  return { kind: "hint", text: HINT, target: target === undefined ? null : (work.ink[target]?.id ?? null) };
});

for (const viewport of [{ width: 1_440, height: 900 }, { width: 1_024, height: 900 }]) {
  test(`ink at both edges stays on the paper beside Hoot's column, ${viewport.width} px`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await signIn(page);
    await answerAbout(page, [0, 1]);
    await openSketch(page);
    const { x, width } = await boxOf(canvas(page));
    await drawWithMouse(page, [x + 6, 400], [x + 160, 400]);
    await drawWithMouse(page, [x + width - 160, 500], [x + width - 6, 500]);
    await follow(page);
    await button(page, "Ask Hoot").click();
    const left = await expectOutlineOnPaper(page);
    await expect(outline(page)).toHaveCount(0);
    await button(page, "Ask Hoot").click();
    const right = await expectOutlineOnPaper(page);
    expect(right[0]).toBeGreaterThan(left[0]);
    await expectInkAt(page, left);
    await expectInkAt(page, right);
  });
}

for (const viewport of [{ width: 1_440, height: 900 }, { width: 820, height: 1_180 }, { width: 390, height: 844 }]) {
  test(`ink the panel does not reach stays where it was drawn, ${viewport.width} px`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await signIn(page);
    await answerLive(page);
    await openSketch(page);
    await drawWithMouse(page, [100, 500], [300, 500]);
    const expectUnmoved = async () => {
      await expectInkAt(page, [110, 500]);
      await expectInkAt(page, [290, 500]);
      await expectPaperAt(page, [200, 490]);
      await expectPaperAt(page, [90, 500]);
      await expectPaperAt(page, [310, 500]);
    };
    await expectUnmoved();
    await follow(page);
    await expect(button(page, "Ask Hoot")).toBeVisible();
    await expectUnmoved();
    await chip(page).click();
    await expect(button(page, "Ask Hoot")).toHaveCount(0);
    await expectUnmoved();
  });
}

test("ink under the panel is brought back on to a narrow paper", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await signIn(page);
  await answerAbout(page, [0]);
  await openSketch(page);
  const { y } = await boxOf(canvas(page));
  await drawWithMouse(page, [100, y + 12], [300, y + 12]);
  await follow(page);
  await button(page, "Ask Hoot").click();
  await expectInkAt(page, await expectOutlineOnPaper(page));
});

test("a shape that was scrolled away comes into view before it is outlined", async ({ page }) => {
  await followBoard(page, ({ work }) => ({ kind: "hint", text: HINT, target: work.ink[0]?.id ?? null }));
  await drawWithMouse(page, [300, 400], [500, 400]);
  await page.mouse.wheel(1_200, 900);
  await expectPaperAt(page, [400, 400]);
  await button(page, "Ask Hoot").click();
  await expect(hint(page)).toBeVisible();
  await expectInkAt(page, await expectOutlineOnPaper(page));
});
