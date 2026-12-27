import { expect, type Page } from "@playwright/test";
import { button, question, seedDraft } from "../support/composer";
import { setMock } from "../support/mock";
import { FORTY_SHAPES } from "../support/shapes";
import { boardMic, failMicrophone, hear, mic, openHome, stallWorklet } from "../support/voice";
import { drawWithMouse, openSketch } from "../support/whiteboard";
import type { Surface } from "./surface";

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

export const VOICE: Surface[] = [
  { name: "notice", show: async (page) => { await openHome(page); await mic(page).click(); } },
  { name: "board-idle", show: async (page) => { await openHome(page); await openSketch(page); } },
  ...STATES.map((state): Surface => ({ name: state.name, moves: true, show: (page) => show(page, state, false) })),
  ...STATES.filter(({ board }) => board).map((state): Surface => ({ name: `board-${state.name}`, moves: true, show: (page) => show(page, state, true) })),
  {
    name: "sent",
    show: async (page) => {
      await hear(page, [["speech", 1], ["room", 1]]);
      await openHome(page, [WORDS]);
      await mic(page).click();
      await button(page, "Use voice").click();
      await expect(question(page)).toHaveValue(WORDS);
      await button(page, "Send").click();
      await expect(page.locator(".turn[data-speaker=hoot] .prose")).toBeVisible();
    },
  },
];
