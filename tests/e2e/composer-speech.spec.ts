import { expect, test, type Page } from "@playwright/test";
import { button, question, readDraft, send } from "./support/composer";
import { resetMock, setMock } from "./support/mock";
import { board, boxOf, closeWith, drawWithMouse, openSketch } from "./support/whiteboard";
import { alert, answered, ASK, hootTurn, pressSend, reading, requestOf, studentTurn } from "./support/work";
import {
  boardMic, composer, expectReleased, failMicrophone, fakeMicrophone, listen, mic, microphoneStates, notice, openHome, transcript, voiceStatus,
} from "./support/voice";

test.use({ launchOptions: fakeMicrophone("tone-bursts.wav") });
test.beforeEach(resetMock);

const PHRASE = "so this block slides";
const HEARD = { timeout: 10_000 };

const caretAt = (page: Page, at: number) =>
  question(page).evaluate((field: HTMLTextAreaElement, position) => field.setSelectionRange(position, position), at);
const caretOf = (page: Page) => question(page).evaluate((field: HTMLTextAreaElement) => field.selectionStart);

/** Speaking, with the first phrase in the caption and its final text held back by the provider. */
async function speakPhrase(page: Page, before = async () => {}) {
  const realtime = await openHome(page, [PHRASE]);
  realtime.holdCompleted();
  await before();
  await listen(page);
  await expect(composer(page).getByText(PHRASE)).toBeVisible();
  return realtime;
}

async function speak(page: Page, text: string) {
  await listen(page);
  await expect(question(page)).toHaveValue(text, HEARD);
  await mic(page).click();
  await expect(mic(page)).toHaveAccessibleName("Talk");
}

test("V-11, V-13: a phrase lands where the microphone was started while the student types elsewhere", async ({ page }) => {
  const realtime = await speakPhrase(page, async () => {
    await question(page).fill("Look on a ramp");
    await caretAt(page, 4);
  });
  await question(page).focus();
  await caretAt(page, 14);
  await question(page).pressSequentially(" of ice");
  realtime.releaseNewestFirst();
  await expect(question(page)).toHaveValue(`Look ${PHRASE} on a ramp of ice`);
  expect(await caretOf(page)).toBe(`Look ${PHRASE} on a ramp of ice`.length);
  await page.keyboard.type("?");
  await expect(question(page)).toHaveValue(`Look ${PHRASE} on a ramp of ice?`);
});

test("V-13: an edited phrase is sent as edited, and a deleted one is nowhere in the request", async ({ page }) => {
  await openHome(page, ["water enters here", "so pressure rises"]);
  await listen(page);
  await expect(question(page)).toHaveValue("water enters here so pressure rises", HEARD);
  await mic(page).click();
  await question(page).fill("air enters here so pressure rises");
  await question(page).fill("air enters here");
  const request = await pressSend(page);
  expect(request).toMatchObject({ question: "air enters here", work: { sketch: null, ink: [], speech: [{ text: "air enters here" }] } });
  expect(JSON.stringify(request)).not.toMatch(/water|pressure/);
});

test("V-19: a phrase waits for an input method to finish, and one undo removes it", async ({ page }) => {
  const realtime = await speakPhrase(page);
  await question(page).focus();
  const input = await page.context().newCDPSession(page);
  await input.send("Input.imeSetComposition", { text: "に", selectionStart: 1, selectionEnd: 1 });
  realtime.releaseNewestFirst();
  await page.waitForTimeout(300);
  await expect(question(page)).toHaveValue("に");
  await input.send("Input.insertText", { text: "日" });
  await expect(question(page)).toHaveValue(new RegExp(PHRASE));
  await page.keyboard.press("Control+z");
  await expect(question(page)).toHaveValue("日");
});

test("V-9, V-10, B-1: Alt+M works on the board, where the words show beside the voice bar", async ({ page }) => {
  await openHome(page, [PHRASE]);
  await listen(page);
  await page.keyboard.press("Alt+KeyM");
  await expectReleased(page);
  await openSketch(page);
  await page.keyboard.press("Alt+KeyM");
  await expect(boardMic(page)).toHaveAccessibleName("Stop recording");
  await expect(transcript(page).filter({ hasText: PHRASE })).toBeVisible(HEARD);
  await page.keyboard.press("Alt+KeyM");
  await expect(boardMic(page)).toHaveAccessibleName("Talk");
});

test("V-10: a press opens the board's transcript up to 40% of the height, and a short one does not move", async ({ page }) => {
  await openHome(page, ["because the ramp takes part of it ".repeat(60).trim()]);
  await listen(page);
  await openSketch(page);
  await expect(transcript(page)).toContainText("Start talking.");
  const short = await boxOf(transcript(page));
  expect(short.height).toBe(60);
  await transcript(page).click();
  await expect(transcript(page)).toHaveAttribute("aria-expanded", "true");
  expect(await boxOf(transcript(page))).toEqual(short);
  await expect(transcript(page)).toContainText("because the ramp", HEARD);
  await expect.poll(async () => (await boxOf(transcript(page))).height).toBeCloseTo(360, 0);
  await transcript(page).click();
  await expect.poll(async () => (await boxOf(transcript(page))).height).toBe(60);
  await page.setViewportSize({ width: 844, height: 390 });
  await expect.poll(async () => (await boxOf(transcript(page))).height).toBe(38);
});

test("V-14: Send while listening waits for the last words and sends them; the chat shows how long was spoken", async ({ page }) => {
  const realtime = await speakPhrase(page);
  await expect(send(page)).toBeEnabled();
  const request = pressSend(page);
  await expect(mic(page)).toHaveAttribute("aria-disabled", "true");
  realtime.releaseNewestFirst();
  const { question: text, work } = await request;
  expect(text).toBe(PHRASE);
  expect(work?.speech.map((phrase) => phrase.text)).toEqual([PHRASE]);
  await expectReleased(page);
  await expect(question(page)).toHaveValue("");
  await expect(voiceStatus(page)).toBeEmpty();
  await answered(page);
  await expect(studentTurn(page)).toContainText(/Spoken for 0:0\d/);
  await expect(reading(page)).toBeVisible();
  await expect(button(page, "Continue sketch")).toHaveCount(0);
  expect(await readDraft(page)).toBeNull();
});

test("C-3, V-14: Send stays available on Pause while the last words are outstanding, and takes them along", async ({ page }) => {
  const realtime = await speakPhrase(page);
  await button(page, "Pause").click();
  await expect(voiceStatus(page)).toHaveText("Paused");
  await expect(composer(page).getByText(PHRASE)).toBeVisible();
  await expect(send(page)).toBeEnabled();
  const request = pressSend(page);
  await expect(mic(page)).toHaveAttribute("aria-disabled", "true");
  realtime.releaseNewestFirst();
  expect((await request).work?.speech.map(({ text }) => text)).toEqual([PHRASE]);
});

test("C-3: Pause with nothing said leaves Send unavailable", async ({ page }) => {
  await openHome(page, ["", "", ""]);
  await listen(page);
  await button(page, "Pause").click();
  await expect(voiceStatus(page)).toHaveText("Paused");
  await expect(send(page)).toBeDisabled();
});

test("V-14: words that never arrive hold the turn back until the student decides", async ({ page }) => {
  await speakPhrase(page);
  let asks = 0;
  await page.route(ASK, (route) => { asks += 1; return route.continue(); });
  await send(page).click();
  const missing = alert(page, "The last few words may be missing.");
  await expect(missing).toBeVisible({ timeout: 6_000 });
  await missing.getByRole("button", { name: "Edit" }).click();
  await expect(missing).toHaveCount(0);
  await expect(question(page)).toBeFocused();
  expect(asks).toBe(0);
  await expect(question(page)).toHaveValue(PHRASE);
  expect((await requestOf(page, () => page.keyboard.press("Control+Enter"))).work?.speech).toHaveLength(1);
});

test("V-14: Send in the notice sends what was heard", async ({ page }) => {
  await speakPhrase(page);
  await send(page).click();
  const missing = alert(page, "The last few words may be missing.");
  await expect(missing).toBeVisible({ timeout: 6_000 });
  const request = await requestOf(page, () => missing.getByRole("button", { name: "Send" }).click());
  expect(request).toMatchObject({ question: PHRASE, work: { speech: [{ text: PHRASE }] } });
  await expect(missing).toHaveCount(0);
});

test("opening Courses while recording stops the microphone; text and phrases come back together", async ({ page }) => {
  await openHome(page, ["water enters here", "and speeds up"]);
  await question(page).fill("Look:");
  await listen(page);
  await expect(question(page)).toHaveValue(/^Look: water enters here/, HEARD);
  await button(page, "Courses").click();
  await expectReleased(page);
  await expect(composer(page)).toHaveCount(0);
  const kept = await readDraft(page);
  expect(kept?.text).toMatch(/^Look: water enters here/);
  expect(kept?.segments.length).toBe(kept?.phrases.length);

  await button(page, "New chat").click();
  await expect(question(page)).toHaveValue(kept!.text);
  await expect(voiceStatus(page)).toBeEmpty();
  expect(await microphoneStates(page)).toEqual(["ended"]);
  await question(page).fill(kept!.text.replace("water", "air"));
  expect((await pressSend(page)).work?.speech[0]).toMatchObject({ text: "air enters here" });
});

test("words still on their way when the view is left reach the draft, and speaking goes on at its end", async ({ page }) => {
  const realtime = await speakPhrase(page);
  await button(page, "Courses").click();
  await expectReleased(page);
  realtime.releaseNewestFirst();
  await expect.poll(async () => (await readDraft(page))?.text).toContain(PHRASE);
  await button(page, "New chat").click();
  await expect(question(page)).toHaveValue(PHRASE);
  await mic(page).click();
  await expect.poll(() => realtime.seen.connections, HEARD).toBe(2);
  expect((await readDraft(page))?.text.startsWith(PHRASE)).toBe(true);
});

test("signing out drops the recording and its words", async ({ page }) => {
  const realtime = await speakPhrase(page);
  await page.getByRole("button", { name: "Menu" }).click();
  await page.getByRole("menuitem", { name: "Sign out" }).click();
  await expectReleased(page);
  await expect(page.getByLabel("Email")).toBeVisible();
  realtime.releaseNewestFirst();
  await page.waitForTimeout(500);
  expect(await readDraft(page)).toBeNull();
});

test("C-6: a spoken turn that was not answered comes back with its phrases", async ({ page }) => {
  await openHome(page, [`${PHRASE} /unreadable`]);
  await speak(page, `${PHRASE} /unreadable`);
  await pressSend(page);
  await expect(alert(page, "Hoot couldn't follow this explanation. Your words are still here.")).toBeVisible();
  await expect(studentTurn(page)).toHaveCount(0);
  expect((await pressSend(page)).work?.speech).toHaveLength(1);
});

test("C-6: another draft begun by speaking is kept, and Edit waits for its last words", async ({ page }) => {
  const realtime = await openHome(page, ["/unreadable why", PHRASE]);
  await speak(page, "/unreadable why");
  await setMock("speed=1");
  await pressSend(page);
  realtime.holdCompleted();
  await listen(page);
  await expect(alert(page, "Your words are still here.")).toBeVisible();
  await expect(composer(page).getByText(PHRASE)).toBeVisible(HEARD);
  await button(page, "Edit").click();
  await expect(mic(page)).toHaveAttribute("aria-disabled", "true");
  realtime.releaseNewestFirst();
  await expect(question(page)).toHaveValue("/unreadable why");
  const parked = studentTurn(page).filter({ hasText: "Unsent draft" });
  await expect(parked).toContainText(PHRASE);
  await expect(parked).toContainText("Spoken for");
  await expectReleased(page).catch(async () => expect(await microphoneStates(page)).toEqual(["ended", "ended"]));
});

test("a spoken turn that could not be stored says what is missing", async ({ page }) => {
  await openHome(page, [`${PHRASE} /unsaved`]);
  await speak(page, `${PHRASE} /unsaved`);
  await pressSend(page);
  await answered(page);
  await expect(hootTurn(page)).toContainText("Your words are saved with this chat, but not when you said them or what Hoot read.");
});

test("a long transcript keeps its end in view, unless the student is reading further up (V-11)", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const long = "the block slides down the ramp and ".repeat(40).trim();
  await openHome(page, [long, "then it stops", "at the wall"]);
  await listen(page);
  await expect(question(page)).toHaveValue(/then it stops$/, HEARD);
  const fromEnd = () => question(page).evaluate((field) => field.scrollHeight - field.clientHeight - field.scrollTop);
  expect(await fromEnd()).toBeLessThanOrEqual(1);
  await question(page).evaluate((field) => { field.scrollTop = 0; });
  await expect(question(page)).toHaveValue(/at the wall$/, HEARD);
  expect(await question(page).evaluate((field) => field.scrollTop)).toBe(0);
});

test("C-7: with the microphone denied, typing and the board still make a turn", async ({ page }) => {
  await openHome(page);
  await failMicrophone(page, "NotAllowedError");
  await mic(page).click();
  await button(page, "Use voice").click();
  await expect(alert(page, "Microphone access is blocked.")).toBeVisible();
  await openSketch(page);
  await drawWithMouse(page, [500, 400], [700, 400]);
  await closeWith(page, "Done");
  await question(page).fill("Why?");
  expect(await pressSend(page)).toMatchObject({ question: "Why?", work: { ink: [{ kind: "ink" }], speech: [] } });
});

test("a blocked microphone on a phone's board gets a full row, with the mic under it", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openHome(page);
  await openSketch(page);
  await failMicrophone(page, "NotAllowedError");
  await boardMic(page).click();
  await button(page, "Use voice").click();
  const blocked = await boxOf(board(page).getByRole("alert").filter({ hasText: "Microphone access is blocked." }));
  const talk = await boxOf(boardMic(page));
  expect(blocked.width).toBeGreaterThan(350);
  expect(talk.y - blocked.y - blocked.height).toBe(8);
});

test("Escape in the notice over the board leaves the board's tool alone", async ({ page }) => {
  await openHome(page);
  await openSketch(page);
  await page.keyboard.press("e");
  await boardMic(page).click();
  await expect(notice(page)).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(notice(page)).toHaveCount(0);
  await expect(button(page, "Eraser")).toHaveAttribute("aria-pressed", "true");
  await expect(board(page)).toBeVisible();
});
