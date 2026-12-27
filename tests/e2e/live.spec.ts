import { expect, test } from "@playwright/test";
import reaction from "../fixtures/contract/live.reaction.json";
import { button } from "./support/composer";
import {
  announced, answerLive, askHoot, chip, follow, followBoard, followSpeech, hint, HINT, hintAt, hootCard, OBSERVE, outline,
} from "./support/live";
import { resetMock } from "./support/mock";
import { signIn } from "./support/signIn";
import { composer, fakeMicrophone, voiceStatus } from "./support/voice";
import { boxOf, closeWith, drawWithMouse, mouseHand, openSketch } from "./support/whiteboard";
import { pressSend } from "./support/work";

test.use({ launchOptions: fakeMicrophone("tone-bursts.wav") });
test.beforeEach(resetMock);

const PAUSE_MS = 3_000;

test.describe("starting and stopping (L-1)", () => {
  test("the notice comes first and once; the chip on the board turns following on and off", async ({ page }) => {
    const requests = await answerLive(page);
    await signIn(page);
    await openSketch(page);
    await expect(chip(page)).toHaveText("Hoot: Not following");
    await chip(page).click();
    const notice = page.getByRole("dialog", { name: "Let Hoot follow along" });
    await expect(notice).toContainText("Hoot will follow your drawing and speech as you work and may reply before you send.");
    await page.keyboard.press("Escape");
    await expect(notice).toHaveCount(0);
    await expect(chip(page)).toHaveText("Hoot: Not following");
    await follow(page);
    expect(await page.evaluate(() => localStorage.getItem("hoot_live_notice"))).toBe("live-1");
    await chip(page).click();
    await expect(chip(page)).toHaveText("Hoot: Not following");
    await expect(hootCard(page)).toHaveCount(0);
    await chip(page).click();
    await expect(chip(page)).toHaveText("Hoot: Following");
    expect(requests).toEqual([]);
  });

  test("following goes on in the composer after Done and ends with the turn", async ({ page }) => {
    await followBoard(page);
    await drawWithMouse(page, [300, 400], [500, 400]);
    await closeWith(page, "Done");
    await expect(composer(page).getByRole("button", { name: "Hoot: Following" })).toBeVisible();
    expect((await pressSend(page)).work?.ink).toHaveLength(1);
    await expect(chip(page)).toHaveCount(0);
    await openSketch(page);
    await expect(chip(page)).toHaveText("Hoot: Not following");
  });

  test("speech alone is enough, from the chip above the voice bar", async ({ page }) => {
    const requests = await followSpeech(page, "water enters here");
    await button(page, "Pause").click();
    await expect.poll(() => requests.length, { timeout: 8_000 }).toBe(1);
    expect(requests[0]).toMatchObject({ asked: false, impasse: false, work: { sketch: null, ink: [], speech: [{ text: "water enters here" }] } });
  });
});

test.describe("staying quiet", () => {
  test("L-2, L-5: a pause is looked at without a word, and an acknowledgement outlines the ink for 2 s", async ({ page }) => {
    const released = Promise.withResolvers<void>();
    const requests = await followBoard(page, async ({ work }) => {
      await released.promise;
      return { kind: "acknowledge", text: "You have marked the inlet.", target: work.ink[0]?.id ?? null };
    });
    await drawWithMouse(page, [300, 400], [500, 400]);
    await expect.poll(() => requests.length, { timeout: 5_000 }).toBe(1);
    expect(requests[0]?.work.sketch).not.toBeNull();
    expect(Math.max(requests[0]?.work.sketch?.width ?? 0, requests[0]?.work.sketch?.height ?? 0)).toBeLessThanOrEqual(768);
    await expect(chip(page)).toHaveText("Hoot: Following");
    await expect(outline(page)).toHaveCount(0);

    released.resolve();
    await expect(outline(page)).toBeVisible();
    const shownAt = Date.now();
    await expect(chip(page)).toHaveText("Hoot: Replying");
    const { y, height } = await boxOf(outline(page));
    expect(Math.abs(y + height / 2 - 400)).toBeLessThan(1);
    await expect(outline(page)).toHaveCSS("outline-offset", "8px");
    await expect(outline(page)).toHaveCSS("outline-style", "dashed");
    await expect(outline(page)).toHaveCount(0);
    expect(Date.now() - shownAt).toBeGreaterThan(1_500);
    await expect(chip(page)).toHaveText("Hoot: Following");
    await expect(hootCard(page).getByText("You have marked the inlet.").first()).toBeVisible();
    await expect(announced(page)).toBeEmpty();
  });

  test("L-3: nothing is asked or shown while the student speaks", async ({ page }) => {
    const requests = await followSpeech(page, "I'm stuck", hintAt);
    await page.waitForTimeout(6_000);
    expect(requests).toEqual([]);
    await button(page, "Pause").click();
    await expect(hint(page)).toBeVisible({ timeout: 8_000 });
    expect(requests).toMatchObject([{ impasse: true }]);
  });

  test("L-3, L-9: a stroke cancels the hint on its way, and it is not shown", async ({ page }) => {
    const released = Promise.withResolvers<void>();
    const requests = await followBoard(page, async (request) => {
      if (request.seq === 1) await released.promise;
      return request.seq === 1 ? hintAt(request) : "quiet";
    });
    await drawWithMouse(page, [300, 400], [500, 400]);
    await expect.poll(() => requests.length, { timeout: 5_000 }).toBe(1);
    const cancelled = page.waitForEvent("requestfailed", (request) => request.url().endsWith(OBSERVE.slice(2)));
    const hand = mouseHand(page);
    await hand.down([300, 500]);
    await cancelled;
    released.resolve();
    await hand.move([400, 500]);
    await page.waitForTimeout(PAUSE_MS + 1_000);
    await hand.up();
    expect(requests).toHaveLength(1);
    await expect(hint(page)).toHaveCount(0);
    await expect(outline(page)).toHaveCount(0);
    await expect.poll(() => requests.length, { timeout: 8_000 }).toBe(2);
    await expect(hint(page)).toHaveCount(0);
  });
});

test.describe("Ask Hoot (L-6)", () => {
  test("L-2, L-5: asks at once, says Thinking, and the hint is announced and can be dismissed", async ({ page }) => {
    const released = Promise.withResolvers<void>();
    const requests = await followBoard(page, async (request) => {
      await released.promise;
      return hintAt(request);
    });
    await expect(button(page, "Ask Hoot")).toHaveAttribute("aria-disabled", "true");
    await drawWithMouse(page, [300, 400], [500, 400]);
    await button(page, "Ask Hoot").click();
    await expect(chip(page)).toHaveText("Hoot: Thinking");
    await expect(button(page, "Ask Hoot")).toHaveAttribute("aria-disabled", "true");
    expect(requests).toMatchObject([{ asked: true }]);
    released.resolve();
    await expect(hint(page)).toBeVisible();
    await expect(announced(page)).toHaveText(HINT);
    await button(page, "Dismiss hint").press("Enter");
    await expect(hint(page)).toHaveCount(0);
    await expect(button(page, "Ask Hoot")).toBeFocused();
  });

  test("L-5: a hint is not announced while the microphone listens", async ({ page }) => {
    await followSpeech(page, "water enters here", hintAt);
    await button(page, "Ask Hoot").click();
    await expect(hint(page)).toBeVisible({ timeout: 8_000 });
    await expect(voiceStatus(page)).toHaveText("Listening");
    await expect(announced(page)).toBeEmpty();
    await button(page, "Pause").click();
    await expect(announced(page)).toHaveText(HINT);
  });

  test.describe("with reduced motion", () => {
    test.use({ contextOptions: { reducedMotion: "reduce" } });
    test("L-5: the outline stays 4 s and goes without fading", async ({ page }) => {
      await followBoard(page, hintAt);
      await askHoot(page);
      const seen = await outline(page).evaluate((element) => new Promise<{ shownFor: number; faded: boolean }>((resolve) => {
        const from = performance.now();
        let faded = false;
        const watch = () => {
          if (!element.isConnected) return resolve({ shownFor: performance.now() - from, faded });
          faded ||= getComputedStyle(element).opacity !== "1";
          requestAnimationFrame(watch);
        };
        watch();
      }));
      expect(seen.faded).toBe(false);
      expect(seen.shownFor).toBeGreaterThan(3_000);
      expect(seen.shownFor).toBeLessThan(4_200);
    });
  });
});

test("Hoot answers over the app's own route, with the student's session and course", async ({ page }) => {
  await signIn(page);
  await openSketch(page);
  await follow(page);
  await drawWithMouse(page, [300, 400], [500, 400]);
  const request = page.waitForRequest(OBSERVE);
  await button(page, "Ask Hoot").click();
  expect((await request).headers().authorization).toMatch(/^Bearer ./);
  await expect(hint(page, reaction.text)).toBeVisible();
  await expect(outline(page)).toBeVisible();
});
