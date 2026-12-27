import { expect, test } from "@playwright/test";
import { axeViolations } from "./support/axe";
import { button, expectShapes } from "./support/composer";
import { announced, askHoot, chip, eventStream, followBoard, HINT, hintAt, hootCard, OBSERVE, STOPPED } from "./support/live";
import { resetMock } from "./support/mock";
import { composer } from "./support/voice";
import { boxOf, canvas, closeWith, drawWithMouse, TABLET } from "./support/whiteboard";
import { pressSend } from "./support/work";

test.beforeEach(resetMock);

test.describe("layout (L-8)", () => {
  test("a wide board takes 64% and Hoot's column 36%, at least 360 px", async ({ page }) => {
    await followBoard(page, hintAt);
    await askHoot(page);
    for (const { width, column } of [{ width: 1_440, column: 0.36 * 1_392 }, { width: 1_024, column: 360 }]) {
      await page.setViewportSize({ width, height: 900 });
      await expect.poll(async () => (await boxOf(hootCard(page))).width).toBeCloseTo(column - 1, 0);
      const [paper, words] = [await boxOf(canvas(page)), await boxOf(hootCard(page))];
      expect(paper.x + paper.width).toBeLessThanOrEqual(words.x);
      expect(paper.width + words.width + 1).toBeCloseTo(width - 48, 0);
    }
    expect(await axeViolations(page, ".board-dialog")).toEqual([]);
  });

  test.describe("under 1,024 px", () => {
    test.use(TABLET);
    test("one card of at most three lines sits beside the paper, and expands", async ({ page }) => {
      const text = `${HINT} `.repeat(4).trim();
      await followBoard(page, () => ({ kind: "hint", text, target: null }));
      for (const viewport of [{ width: 820, height: 1180 }, { width: 390, height: 844 }, { width: 844, height: 390 }]) {
        await page.setViewportSize(viewport);
        await drawWithMouse(page, [100, 280], [200, 280]);
        const before = await boxOf(hootCard(page));
        await button(page, "Ask Hoot").click();
        const words = hootCard(page).getByRole("button", { name: text });
        await expect(words).toHaveAttribute("aria-expanded", "false");
        await expect(words.locator("..")).toHaveCSS("transform", "none");
        expect((await boxOf(words)).height).toBeLessThanOrEqual(66);
        const card = await boxOf(hootCard(page));
        expect(card).toEqual(before);
        expect(card.y + card.height).toBeLessThanOrEqual((await boxOf(canvas(page))).y);
        await words.click();
        await expect(words).toHaveAttribute("aria-expanded", "true");
        expect((await boxOf(words)).height).toBeGreaterThan(before.height - 16);
        await expect.poll(() => axeViolations(page, ".board-dialog")).toEqual([]);
        await button(page, "Dismiss hint").click();
      }
    });
  });
});

test.describe("a failure (T-3)", () => {
  const failures = [
    ["a course the student has left", { status: 403 }],
    ["the limit", { status: 429 }],
    ["a server error", { status: 500 }],
    ["an error event", { contentType: "text/event-stream", body: eventStream("error", { seq: 1, code: "observation_failed" }) }],
    ["a lost connection", null],
  ] as const;

  for (const [name, response] of failures) {
    test(`${name} stops Live, says so and leaves the turn alone`, async ({ page }) => {
      await followBoard(page);
      await page.route(OBSERVE, (route) => (response === null ? route.abort() : route.fulfill(response)));
      await drawWithMouse(page, [300, 400], [500, 400]);
      await button(page, "Ask Hoot").click();
      await expect(chip(page)).toHaveText("Hoot: Not following");
      await expect(announced(page)).toHaveText(STOPPED);
      await expectShapes(page, 1);
      await closeWith(page, "Done");
      await expect(composer(page).getByText(STOPPED).last()).toBeVisible();
      expect((await pressSend(page)).work?.ink).toHaveLength(1);
    });
  }

  test("no answer within 20 s", async ({ page }) => {
    test.setTimeout(45_000);
    await followBoard(page);
    await page.route(OBSERVE, () => new Promise(() => undefined));
    await drawWithMouse(page, [300, 400], [500, 400]);
    await button(page, "Ask Hoot").click();
    await expect(chip(page)).toHaveText("Hoot: Not following", { timeout: 22_000 });
    await expect(announced(page)).toHaveText(STOPPED);
  });
});
