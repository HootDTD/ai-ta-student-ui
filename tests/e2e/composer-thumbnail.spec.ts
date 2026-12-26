import { expect, test, type Page } from "@playwright/test";
import { button, tile } from "./support/composer";
import { resetMock } from "./support/mock";
import { type Point } from "./support/pointer";
import { signIn } from "./support/signIn";
import { boxOf, closeWith, drawWithMouse, openSketch } from "./support/whiteboard";

test.beforeEach(resetMock);

const STROKES: [Point, Point][] = [
  [[370, 250], [1_070, 250]],
  [[370, 550], [1_070, 550]],
  [[500, 300], [500, 500]],
  [[940, 300], [940, 500]],
];

async function darknessAt(page: Page, points: Point[]): Promise<number[]> {
  const shot = await page.screenshot({ clip: await boxOf(tile(page).locator("img")) });
  return page.evaluate(async ({ png, spots }) => {
    const bitmap = await createImageBitmap(new Blob([Uint8Array.from(atob(png), (character) => character.charCodeAt(0))]));
    const context = new OffscreenCanvas(bitmap.width, bitmap.height).getContext("2d");
    if (context === null) throw new Error("The browser refused a canvas");
    context.drawImage(bitmap, 0, 0);
    return spots.map(([x, y]) => {
      const { data } = context.getImageData(Math.round(x) - 2, Math.round(y) - 2, 4, 4);
      return 255 - Math.min(...data.filter((_, index) => index % 4 === 0));
    });
  }, { png: shot.toString("base64"), spots: points });
}

test("W-6: every stroke of a wide sketch shows in its thumbnail, and only the draft is dimmed", async ({ page }) => {
  await signIn(page);
  await openSketch(page);
  for (const [from, to] of STROKES) await drawWithMouse(page, from, to);
  await closeWith(page, "Cancel");
  await expect(page.getByText("Draft, not attached")).toBeVisible();

  const { width, height } = await boxOf(tile(page).locator("img"));
  await expect(tile(page).locator("img")).toHaveJSProperty("naturalWidth", width);
  await expect(tile(page).locator("img")).toHaveJSProperty("naturalHeight", height);
  const scale = (width - 8) / (700 + 48);
  const middles = STROKES.map(([[x0, y0], [x1, y1]]): Point => [
    width / 2 + ((x0 + x1) / 2 - 720) * scale,
    height / 2 + ((y0 + y1) / 2 - 400) * scale,
  ]);
  const draft = await darknessAt(page, middles);
  expect(Math.max(...draft)).toBeLessThan(120);
  await button(page, "Attach").click();
  await expect(button(page, "Attach")).toHaveCount(0);
  const attached = await darknessAt(page, middles);
  expect(Math.min(...attached)).toBeGreaterThan(180);
});
