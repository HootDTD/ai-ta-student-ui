import { expect, test } from "@playwright/test";
import { button, question, readDraft } from "./support/composer";
import { resetMock } from "./support/mock";
import { alert } from "./support/work";
import {
  announcements, composer, expectReleased, fakeMicrophone, listen, meterHeight, mic, microphoneStates, notice, openHome, voiceStatus,
} from "./support/voice";

test.use({ launchOptions: fakeMicrophone("tone-bursts.wav") });
test.beforeEach(resetMock);

const HEARD = { timeout: 10_000 };

test("the first press shows the notice, and only Use voice opens the microphone (V-1, V-20, V-21)", async ({ page }) => {
  await openHome(page);
  await mic(page).click();
  await expect(notice(page)).toContainText(
    "Hoot turns your speech into text using OpenAI. Hoot does not keep the recording or use your voice to identify you. " +
    "The transcript is saved with your question. OpenAI may keep a copy for up to 30 days for safety review, or longer if " +
    "the law requires. Hoot's answer is saved with this chat. Please don't record other people.",
  );
  await button(page, "Type instead").click();
  await expect(notice(page)).toHaveCount(0);
  expect(await microphoneStates(page)).toEqual([]);

  await listen(page);
  expect(await microphoneStates(page)).toEqual(["live"]);
  await mic(page).click();
  await expect(mic(page)).toHaveAccessibleName("Talk");
  await mic(page).click();
  await expect(voiceStatus(page)).toHaveText("Listening");
  await expect(notice(page)).toHaveCount(0);
});

test("words appear in the caption, then as final text, and Stop releases the microphone (F-4, V-3, V-7, V-10)", async ({ page }) => {
  const realtime = await openHome(page, ["So this block", "slides down"]);
  realtime.holdCompleted();
  await listen(page);
  await expect(composer(page).getByText("Start talking. Pause whenever you need to.")).toBeVisible();
  await expect(composer(page).getByText("So this block")).toBeVisible();
  await expect(composer(page).getByText("Start talking.")).toHaveCount(0);
  await expect(question(page)).toHaveValue("");

  realtime.releaseNewestFirst();
  await expect(question(page)).toHaveValue(/^So this block/);
  await mic(page).click();
  await expectReleased(page);
  await expect(voiceStatus(page)).toBeEmpty();
  await expect(mic(page)).toHaveAccessibleName("Talk");
});

test("Stop leaves the bar in place until finishing takes noticeably long (V-3, V-8)", async ({ page }) => {
  const realtime = await openHome(page, ["So this block"]);
  realtime.holdCompleted();
  await listen(page);
  await expect(composer(page).getByText("So this block")).toBeVisible();
  const layout = () => page.evaluate(() => ({
    status: document.querySelector(".composer [role=status]")?.textContent,
    lefts: [...document.querySelectorAll(".composer canvas, .composer [role=timer]")].map((element) => element.getBoundingClientRect().x),
  }));
  const before = await layout();
  await mic(page).click();
  await expect(button(page, "Pause")).toHaveCount(0);
  expect(await layout()).toEqual(before);
  await expect(voiceStatus(page)).toHaveText("Finishing transcript");
  expect((await layout()).lefts[1]).toBe(before.lefts[1]);
});

test("the meter follows the real level and nothing extra is announced (V-8, V-16)", async ({ page }) => {
  await openHome(page, ["one", "two"]);
  await listen(page);
  await expect.poll(() => meterHeight(page)).toBeGreaterThan(10);
  await expect(question(page)).toHaveValue(/one/, HEARD);
  const heard = await announcements(page);
  expect(heard.at(-1)).toBe("Listening");
  expect(heard.filter((text) => !["Waiting for microphone permission", "Starting", "Listening"].includes(text))).toEqual([]);
});

test("Pause mutes the track, Resume continues, and 60 s of pause releases it (V-7)", async ({ page }) => {
  await page.clock.install();
  await openHome(page);
  await listen(page);
  await button(page, "Pause").click();
  await expect(voiceStatus(page)).toHaveText("Paused");
  expect(await microphoneStates(page)).toEqual(["disabled"]);
  await button(page, "Resume").click();
  await expect(voiceStatus(page)).toHaveText("Listening");
  expect(await microphoneStates(page)).toEqual(["live"]);

  await button(page, "Pause").click();
  await page.clock.fastForward(60_000);
  await expectReleased(page);
  await expect(voiceStatus(page)).toHaveText("Paused");
  await button(page, "Resume").click();
  await expect.poll(() => microphoneStates(page)).toEqual(["ended", "live"]);
});

test("hiding the tab releases the microphone, says why and does not resume (V-6)", async ({ page }) => {
  await openHome(page);
  await listen(page);
  const setVisibility = (value: string) => page.evaluate((state) => {
    Object.defineProperty(document, "visibilityState", { value: state, configurable: true });
    document.dispatchEvent(new Event("visibilitychange"));
  }, value);
  await setVisibility("hidden");
  await expectReleased(page);
  await expect(voiceStatus(page)).toHaveText("Paused because you left this tab");
  await setVisibility("visible");
  await page.waitForTimeout(1_000);
  await expect(voiceStatus(page)).toHaveText("Paused because you left this tab");
  expect(await microphoneStates(page)).toEqual(["ended"]);
});

test("Alt+M starts and stops (V-9)", async ({ page }) => {
  await openHome(page);
  await listen(page);
  await page.keyboard.press("Alt+KeyM");
  await expect(mic(page)).toHaveAccessibleName("Talk");
  await expectReleased(page);
  await page.keyboard.press("Alt+KeyM");
  await expect(voiceStatus(page)).toHaveText("Listening");
});

test("Turn off voice ends the session and asks again next time (V-22)", async ({ page }) => {
  await openHome(page);
  await expect(button(page, "Voice options")).toHaveCount(0);
  await listen(page);
  await button(page, "Voice options").click();
  await button(page, "Turn off voice").click();
  await expectReleased(page);
  await expect(mic(page)).toBeFocused();
  await mic(page).click();
  await expect(notice(page)).toBeVisible();
});

test("no audio reaches Hoot or the browser's storage, and no provider key reaches the page (P-1, P-3)", async ({ page, baseURL }) => {
  const [bodies, answers]: [string, Promise<string>][][] = [[], []];
  page.on("request", (request) => { if (request.postData() !== null) bodies.push([request.url(), Promise.resolve(request.postData()!)]); });
  page.on("response", (response) => { if (response.url().includes("/api/")) answers.push([response.url(), response.text()]); });
  const realtime = await openHome(page, ["one"]);
  bodies.length = 0;
  await listen(page);
  await expect(question(page)).toHaveValue(/one/, HEARD);
  expect(realtime.seen.audioBytes).toBeGreaterThan(0);
  await mic(page).click();
  await expect(mic(page)).toHaveAccessibleName("Talk");

  expect(bodies.length).toBeGreaterThan(0);
  for (const [url, body] of bodies) {
    expect(url).toBe(`${baseURL}/api/speech/token`);
    expect(JSON.parse(await body)).toEqual({ notice: "voice-2", search_space_id: 101 });
  }
  for (const [, answer] of answers) expect(await answer).not.toMatch(/sk-/);
  expect((await readDraft(page))?.text).toBe("one");
  const stored = await page.evaluate(async () => ({
    local: Object.keys(localStorage).sort(),
    session: Object.keys(sessionStorage),
    databases: await indexedDB.databases(),
    caches: await caches.keys(),
  }));
  expect(stored).toEqual({ local: expect.arrayContaining(["hoot_voice_notice"]), session: ["hoot_work_draft_v1"], databases: [], caches: [] });
});

test("a lost connection keeps recording, and Resume follows when it cannot be restored (E-1)", async ({ page }) => {
  test.setTimeout(60_000);
  const realtime = await openHome(page, ["one"]);
  await listen(page);
  await expect(question(page)).toHaveValue("one", HEARD);
  await page.route("**/api/speech/token", (route) => route.abort());
  await realtime.drop();
  await expect(voiceStatus(page)).toHaveText("Reconnecting. Still recording.");
  expect(await microphoneStates(page)).toEqual(["live"]);
  const lost = alert(page, "Connection lost");
  await expect(lost).toHaveText(/^Connection lost at 0:\d\d\. Everything before that is saved\. Resume$/, { timeout: 30_000 });
  await expect(question(page)).toHaveValue("one");
  await page.unroute("**/api/speech/token");
  await lost.getByRole("button", { name: "Resume" }).click();
  await expect(voiceStatus(page)).toHaveText("Listening");
});

test("words that never arrive are reported as missing, and what was heard is kept (E-1)", async ({ page }) => {
  const realtime = await openHome(page, ["So this block"]);
  realtime.holdCompleted();
  await listen(page);
  await expect(composer(page).getByText("So this block")).toBeVisible();
  await mic(page).click();
  await expect(voiceStatus(page)).toHaveText("Finishing transcript");
  await expect(alert(page, "The last few words may be missing.")).toBeVisible();
  await expect(question(page)).toHaveValue("So this block");
});
