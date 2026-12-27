import { expect, test, type Page } from "@playwright/test";
import { button, question, seedDraft } from "../support/composer";
import { resetMock, setMock } from "../support/mock";
import { drawWithMouse, openSketch } from "../support/whiteboard";
import { FORTY_SHAPES } from "../support/shapes";
import { boardMic, failMicrophone, fakeMicrophone, hear, mic, openHome, stallWorklet } from "../support/voice";
import { LAYOUTS, settled, THEMES } from "./layouts";

const WORDS = "so water enters at the wide end of the pipe and it speeds up here because the pipe narrows";
const LONG = "the block slides down the ramp because gravity pulls it along the slope while friction holds it back ".repeat(17).trim();

type State = {
  name: string;
  heard?: Parameters<typeof hear>[1];
  transcripts?: string[];
  /** The words stay in the caption. */
  held?: boolean;
  seeded?: boolean;
  /** The audio code never loads. */
  stalled?: boolean;
  before?: (page: Page) => Promise<void>;
  after?: (page: Page) => Promise<void>;
  /** Shown on the board as well. */
  board?: boolean;
};

const HIDE = (page: Page) => page.evaluate(() => {
  Object.defineProperty(document, "visibilityState", { value: "hidden", configurable: true });
  document.dispatchEvent(new Event("visibilitychange"));
});

const STATES: State[] = [
  { name: "requesting", board: true, before: (page) => page.evaluate(() => { navigator.mediaDevices.getUserMedia = () => new Promise(() => undefined); }) },
  { name: "starting", board: true, stalled: true },
  { name: "listening", board: true, heard: [["speech", 4]] },
  { name: "caption", board: true, heard: [["speech", 11], ["room", 1]], transcripts: [WORDS], held: true },
  { name: "with-sketch", board: true, heard: [["speech", 1], ["room", 1], ["speech", 1], ["room", 1]], transcripts: [WORDS, "so the pressure must fall"], seeded: true },
  { name: "long-transcript", board: true, heard: [["speech", 11], ["room", 1]], transcripts: [LONG] },
  { name: "quiet", board: true, heard: [["quiet", 5]] },
  { name: "long-silence", heard: [["room", 9]] },
  { name: "inactivity-warning", heard: [["room", 91]] },
  { name: "last-minute", board: true, heard: [["speech", 541]] },
  { name: "paused", board: true, heard: [["speech", 4]], after: (page) => button(page, "Pause").last().click() },
  { name: "resumed", board: true, heard: [["speech", 4]], after: async (page) => { await button(page, "Pause").last().click(); await button(page, "Resume").last().click(); } },
  { name: "paused-long-transcript", heard: [["speech", 11], ["room", 1]], transcripts: [LONG], after: async (page) => { await expect(question(page)).toHaveValue(LONG); await button(page, "Pause").last().click(); } },
  { name: "paused-hidden", heard: [["speech", 4]], after: HIDE },
  { name: "paused-inactive", board: true, heard: [["room", 121]] },
  { name: "options", board: true, heard: [["speech", 4]], after: (page) => button(page, "Voice options").last().click() },
  { name: "finishing", board: true, heard: [["speech", 4], ["room", 1]], transcripts: [WORDS], held: true, after: async (page) => { await button(page, "Stop recording").last().click(); await page.waitForTimeout(700); } },
  { name: "limit-reached", heard: [["speech", 601]], transcripts: [WORDS] },
  { name: "words-missing", heard: [["speech", 4], ["room", 1]], transcripts: [WORDS], held: true, after: async (page) => { await button(page, "Stop recording").last().click(); await expect(page.getByText("The last few words may be missing.")).toBeVisible({ timeout: 8_000 }); } },
  { name: "no-input", board: true, heard: [["nothing", 3]] },
  { name: "denied", board: true, before: (page) => failMicrophone(page, "NotAllowedError") },
  { name: "unavailable", board: true, before: () => setMock("speech=503") },
];

async function show(page: Page, { heard, transcripts, held, seeded, stalled, before, after }: State, onBoard: boolean) {
  if (seeded) await seedDraft(page, FORTY_SHAPES, "");
  if (stalled) await stallWorklet(page);
  if (heard) await hear(page, heard);
  const realtime = await openHome(page, transcripts);
  await before?.(page);
  if (onBoard) {
    await openSketch(page);
    if (!seeded) await drawWithMouse(page, [120, 420], [280, 470]);
  }
  await (onBoard ? boardMic(page) : mic(page)).click();
  if (held) realtime.holdCompleted();
  await button(page, "Use voice").click();
  if (transcripts) await expect.poll(() => realtime.seen.commits).toBeGreaterThan(0);
  await after?.(page);
  await page.waitForTimeout(700);
}

test.use({ launchOptions: fakeMicrophone("tone-bursts.wav") });
test.beforeEach(resetMock);

for (const { size, use } of LAYOUTS) {
  for (const theme of THEMES) {
    test.describe(`${size} ${theme}`, () => {
      test.use({ ...use, colorScheme: theme });
      const path = (name: string) => `test-results/review/voice/${name}-${size}-${theme}.png`;

      test("voice notice", async ({ page }) => {
        await openHome(page);
        await mic(page).click();
        await settled(page, path("notice"));
      });
      test("voice board-idle", async ({ page }) => {
        await openHome(page);
        await openSketch(page);
        await settled(page, path("board-idle"));
      });
      for (const state of STATES) {
        test(`voice ${state.name}`, async ({ page }) => {
          await show(page, state, false);
          await page.screenshot({ path: path(state.name), animations: "disabled", caret: "hide" });
        });
        if (state.board) test(`voice board-${state.name}`, async ({ page }) => {
          await show(page, state, true);
          await page.screenshot({ path: path(`board-${state.name}`), animations: "disabled", caret: "hide" });
        });
      }
      test("voice sent", async ({ page }) => {
        await hear(page, [["speech", 1], ["room", 1]]);
        await openHome(page, [WORDS]);
        await mic(page).click();
        await button(page, "Use voice").click();
        await expect(question(page)).toHaveValue(WORDS);
        await button(page, "Send").click();
        await expect(page.locator(".turn[data-speaker=hoot] .prose")).toBeVisible();
        await settled(page, path("sent"));
      });
    });
  }
}
