import { expect, test, type Page } from "@playwright/test";
import { button, expectShapes, question, readDraft, send, tile } from "./support/composer";
import { answerLive, chip, follow, hint, hintAt } from "./support/live";
import { resetMock } from "./support/mock";
import { board, boxOf, canvas, closeWith, drawWithMouse, openSketch, strip, TABLET } from "./support/whiteboard";
import { answered, expectShellInPlace, pressSend, reading, studentTurn, thumbnail } from "./support/work";
import { drawBox } from "./surfaces/onHome";
import { axeViolations } from "./support/axe";
import { boardMic, composer, fakeMicrophone, listen, mic, microphoneStates, openHome, transcript, voiceStatus } from "./support/voice";

test.use({ launchOptions: fakeMicrophone("tone-bursts.wav") });
test.beforeEach(resetMock);

const storedPhrases = (page: Page) => expect.poll(async () => (await readDraft(page))?.segments.length ?? 0, { timeout: 10_000 });

test("B-1, B-2, B-3, B-4, W-6: one session runs through opening, Cancel, drawing and Done, and one turn carries both", async ({ page }) => {
  await openHome(page, ["water enters here", "and leaves there"]);
  await listen(page);
  await openSketch(page);
  await closeWith(page, "Cancel");
  await expect(voiceStatus(page)).toHaveText("Listening");
  await openSketch(page);
  await expect(boardMic(page)).toHaveAccessibleName("Stop recording");
  const bar = await boxOf(board(page).locator(".board-speech__bar"));
  expect((await boxOf(strip(page))).y - bar.y - bar.height).toBe(8);
  expect(await axeViolations(page, ".board-dialog")).toEqual([]);
  await drawWithMouse(page, [500, 300], [700, 300]);
  await expect(voiceStatus(page)).toHaveText("Listening");
  await expect(transcript(page)).toContainText("water enters here and leaves there", { timeout: 10_000 });
  await drawWithMouse(page, [500, 400], [700, 400]);
  await closeWith(page, "Done");
  await expect(voiceStatus(page)).toHaveText("Listening");
  expect(await microphoneStates(page)).toEqual(["live"]);

  const { question: text, work } = await pressSend(page);
  expect(text).toBe("water enters here and leaves there");
  expect(work?.speech.map((phrase) => phrase.text)).toEqual(["water enters here", "and leaves there"]);
  expect(work?.ink).toHaveLength(2);
  expect(work?.ink[0].t0).toBeGreaterThan(work!.speech[0].t0);
  expect(work?.sketch).not.toBeNull();
  await answered(page);
  await expect(studentTurn(page)).toContainText("Spoken for");
  await expect(thumbnail(page)).toBeVisible();
  await expect(reading(page)).toBeVisible();
});

test("B-5: removing the sketch keeps the words, and stopping the microphone keeps the sketch", async ({ page }) => {
  await openHome(page, ["water enters here"]);
  await openSketch(page);
  await drawWithMouse(page, [500, 300], [700, 300]);
  await closeWith(page, "Done");
  await listen(page);
  await expect(question(page)).toHaveValue("water enters here", { timeout: 10_000 });
  await mic(page).click();
  await expect(tile(page)).toBeVisible();
  await button(page, "Remove sketch").click();
  await expect(question(page)).toHaveValue("water enters here");
  expect((await pressSend(page)).work).toMatchObject({ sketch: null, ink: [], speech: [{ text: "water enters here" }] });
});

test("TL-7, C-10: one clock runs through a restart of the microphone and a reload, and a new turn starts at 0", async ({ page }) => {
  await openHome(page, ["water enters here"]);
  await listen(page);
  await storedPhrases(page).toBe(1);
  await mic(page).click();
  await openSketch(page);
  await drawWithMouse(page, [500, 300], [700, 300]);
  await closeWith(page, "Done");
  const [drawn] = await expectShapes(page, 1);
  const [spoken] = (await readDraft(page))!.segments;
  expect(drawn.t0).toBeGreaterThan(spoken.t1);

  await page.reload();
  await expect(question(page)).toHaveValue("water enters here");
  await openSketch(page);
  await drawWithMouse(page, [500, 500], [700, 500]);
  await closeWith(page, "Done");
  const [, later] = await expectShapes(page, 2);
  expect(later.t0).toBeGreaterThanOrEqual(drawn.t1);
  expect((await readDraft(page))!.segments).toEqual([spoken]);

  await pressSend(page);
  await answered(page);
  const opened = await page.evaluate(() => performance.now());
  await openSketch(page);
  await drawWithMouse(page, [500, 300], [700, 300]);
  const [fresh] = await expectShapes(page, 1);
  expect(fresh.t1).toBeLessThan(await page.evaluate((from) => performance.now() - from, opened));
});

test("Continue sketch after speaking sets the spoken draft aside", async ({ page }) => {
  await openHome(page, ["water enters here"]);
  await openSketch(page);
  await drawWithMouse(page, [500, 300], [700, 300]);
  await closeWith(page, "Done");
  await pressSend(page);
  await answered(page);
  await listen(page);
  await expect(question(page)).toHaveValue("water enters here", { timeout: 10_000 });
  await button(page, "Continue sketch").click();
  await expect(board(page)).toBeVisible();
  await closeWith(page, "Cancel");
  await expect(question(page)).toHaveValue("");
  await expect(voiceStatus(page)).toBeEmpty();
  await expect(studentTurn(page).filter({ hasText: "Unsent draft" })).toContainText("water enters here");
});

for (const [width, height] of [[844, 390], [667, 375]]) {
  test.describe(`on a phone on its side, ${width} px`, () => {
    test.use({ ...TABLET, viewport: { width, height } });
    test("Stop and Send stay in the window with a sketch, the microphone and a hint", async ({ page }) => {
      const expectInWindow = async () => {
        for (const control of [mic(page), send(page)]) await expect(control).toBeInViewport({ ratio: 1 });
        await expectShellInPlace(page);
      };
      await answerLive(page, hintAt);
      await openHome(page);
      await openSketch(page);
      await drawBox(page);
      await closeWith(page, "Done");
      await listen(page);
      await expect(composer(page).locator(".voice-caption")).toBeVisible();
      await expectInWindow();
      await expect(async () => {
        const [presence, bar] = [await boxOf(chip(page)), await boxOf(composer(page).locator(".voice-bar"))];
        expect(presence.y).toBe(bar.y);
        expect(presence.x + presence.width).toBeLessThanOrEqual(bar.x);
      }).toPass({ timeout: 5_000 });
      await follow(page);
      await button(page, "Ask Hoot").click();
      await expect(hint(page)).toBeVisible();
      await expectInWindow();
      expect(await axeViolations(page)).toEqual([]);
    });
  });
}

test.describe("on a tablet", () => {
  test.use(TABLET);
  test("B-1: speech sits under the top bar, out of the palm's reach, with 48 px targets", async ({ page }) => {
    await openHome(page);
    await openSketch(page);
    await boardMic(page).tap();
    await button(page, "Use voice").tap();
    await expect(boardMic(page)).toHaveAccessibleName("Stop recording");
    await expect(transcript(page)).toContainText("Start talking.");
    const [words, paper] = [await boxOf(transcript(page)), await boxOf(canvas(page))];
    expect(words.y - paper.y).toBe(8);
    expect(words.x + words.width).toBeLessThanOrEqual(820);
    expect((await boxOf(boardMic(page))).height).toBeGreaterThanOrEqual(48);
  });
});
