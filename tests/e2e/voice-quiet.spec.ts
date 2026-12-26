import { expect, test } from "@playwright/test";
import { resetMock } from "./support/mock";
import { announcements, composer, fakeMicrophone, listen, openHome, voiceStatus } from "./support/voice";

test.use({ launchOptions: fakeMicrophone("quiet-speech.wav") });
test.beforeEach(resetMock);

test("V-4, V-16: quiet speech is pointed out on screen but not announced", async ({ page }) => {
  await openHome(page, [], { autoGainControl: false, noiseSuppression: false, echoCancellation: false });
  await listen(page);
  await expect(composer(page).getByText("Too quiet to hear. Move closer to the microphone.")).toBeVisible({ timeout: 10_000 });
  await expect(voiceStatus(page)).toHaveText("Listening");
  expect((await announcements(page)).join()).not.toContain("Too quiet");
});
