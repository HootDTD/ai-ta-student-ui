import { expect, test } from "@playwright/test";
import { button } from "./support/composer";
import { resetMock } from "./support/mock";
import { alert, ASK } from "./support/work";
import { announcements, fakeMicrophone, listen, meterHeight, mic, openHome, voiceStatus } from "./support/voice";

test.use({ launchOptions: fakeMicrophone("silence.wav") });
test.beforeEach(resetMock);

test("V-4, V-8: 30 s of silence sends nothing, keeps the meter flat and is never called too quiet", async ({ page }) => {
  test.setTimeout(60_000);
  await openHome(page);
  let asks = 0;
  await page.route(ASK, (route) => { asks += 1; return route.abort(); });
  await listen(page);
  await expect(alert(page, "The microphone is silent. Check that it isn't muted.")).toBeVisible();
  const deadline = Date.now() + 30_000;
  while (Date.now() < deadline) {
    expect(await meterHeight(page)).toBeLessThanOrEqual(4);
    await expect(page.getByText("Too quiet")).toHaveCount(0);
    await page.waitForTimeout(1_000);
  }
  await expect(voiceStatus(page)).toHaveText("Listening");
  expect(asks).toBe(0);
  expect((await announcements(page)).join()).not.toContain("Take your time");
});

test("E-1: stopping without a word says that nothing was heard", async ({ page }) => {
  await openHome(page);
  await listen(page);
  await mic(page).click();
  const nothing = alert(page, "No speech detected. Check your microphone, then try again.");
  await nothing.getByRole("button", { name: "Try again" }).click();
  await expect(mic(page)).toHaveAccessibleName("Stop recording");
  await expect(mic(page)).toBeFocused();
  await expect(button(page, "Try again")).toHaveCount(0);
});
