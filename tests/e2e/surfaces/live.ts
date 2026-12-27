import { expect, type Page } from "@playwright/test";
import { button, question, seedDraft } from "../support/composer";
import { answerLive, chip, follow, HINT, hint, hootCard, OBSERVE, outline, STOPPED } from "../support/live";
import { FORTY_SHAPES } from "../support/shapes";
import { hear, mic, openHome } from "../support/voice";
import { closeWith, openSketch } from "../support/whiteboard";
import type { Surface } from "./surface";

const WORDS = "so water enters at the wide end of the pipe and it speeds up here because the pipe narrows";
const LONG = `${HINT} Look at the two walls you drew on the right, and at how much water has to pass between them each second.`;

const ask = async (page: Page) => {
  await button(page, "Ask Hoot").click();
  await expect(hint(page)).toBeVisible();
};
const askAndWait = async (page: Page) => {
  await ask(page);
  await expect(chip(page)).toHaveText("Hoot: Following");
};
const hintLong = (page: Page) => answerLive(page, () => ({ kind: "hint", text: LONG, target: null }));
const fail = async (page: Page) => {
  await page.route(OBSERVE, (route) => route.abort());
  await button(page, "Ask Hoot").click();
  await expect(hootCard(page).getByText(STOPPED).last()).toBeVisible();
};
const expand = async (page: Page) => {
  const more = hootCard(page).getByRole("button", { name: LONG });
  if (await more.isVisible()) await more.click();
};

const ON_BOARD: [name: string, act: (page: Page) => Promise<unknown>][] = [
  ["not-following", () => Promise.resolve()],
  ["notice", (page) => chip(page).click()],
  ["following", follow],
  ["thinking", async (page) => { await page.route(OBSERVE, () => undefined); await follow(page); await button(page, "Ask Hoot").click(); }],
  ["replying", async (page) => { await follow(page); await ask(page); }],
  ["acknowledgement", async (page) => {
    await answerLive(page, ({ work }) => ({ kind: "acknowledge", text: "You have marked the inlet on the left.", target: work.ink.at(8)?.id ?? null }));
    await follow(page);
    await expect(outline(page)).toBeVisible({ timeout: 8_000 });
  }],
  ["hint", async (page) => { await follow(page); await askAndWait(page); }],
  ["long-hint", async (page) => { await hintLong(page); await follow(page); await askAndWait(page); }],
  ["long-hint-expanded", async (page) => { await hintLong(page); await follow(page); await askAndWait(page); await expand(page); }],
  ["stopped", async (page) => { await follow(page); await fail(page); }],
];

const IN_COMPOSER: typeof ON_BOARD = [
  ["composer-following", follow],
  ["composer-hint", async (page) => { await follow(page); await askAndWait(page); }],
  ["composer-long-hint", async (page) => { await hintLong(page); await follow(page); await askAndWait(page); }],
  ["composer-stopped", async (page) => { await follow(page); await fail(page); }],
];

const WITH_VOICE: typeof ON_BOARD = [
  ["voice-not-following", () => Promise.resolve()],
  ["voice-following", follow],
  ["voice-hint", async (page) => { await follow(page); await askAndWait(page); }],
];

const hintOnShape = (page: Page) => answerLive(page, ({ work }) => ({ kind: "hint", text: HINT, target: work.ink.at(6)?.id ?? null }));

async function openDrawn(page: Page) {
  await seedDraft(page, FORTY_SHAPES, "Why does the pressure fall here?");
  await hintOnShape(page);
  await openHome(page);
  await openSketch(page);
}

async function speak(page: Page) {
  await hear(page, [["speech", 1], ["room", 1]]);
  await hintOnShape(page);
  await openHome(page, [WORDS]);
  await mic(page).click();
  await button(page, "Use voice").click();
  await expect(question(page)).toHaveValue(WORDS);
}

export const LIVE: Surface[] = [
  ...ON_BOARD.map(([name, act]): Surface => ({ name, show: async (page) => { await openDrawn(page); await act(page); } })),
  ...IN_COMPOSER.map(([name, act]): Surface => ({ name, show: async (page) => { await openDrawn(page); await act(page); await closeWith(page, "Done"); } })),
  ...WITH_VOICE.map(([name, act]): Surface => ({
    name,
    moves: true,
    show: async (page) => { await speak(page); await act(page); await page.waitForTimeout(700); },
  })),
];
