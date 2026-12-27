import { expect, type Page } from "@playwright/test";
import { button, question, send, tile } from "../support/composer";
import { setMock } from "../support/mock";
import { alert, answered, ASK, doubtful, field, KEPT, openStoredChat, serveReading, studentTurn, thumbnail } from "../support/work";
import { onHome } from "./onHome";

const ask = async (page: Page, text: string) => {
  await button(page, "Attach").click();
  await question(page).fill(text);
  await send(page).click();
};

const showTurn = async (page: Page) => {
  await answered(page);
  await studentTurn(page).last().scrollIntoViewIfNeeded();
};

const failBehind = async (page: Page) => {
  await setMock("speed=1");
  await ask(page, "Why does the pressure fall here? /unreadable");
  await question(page).fill("And what happens in the wide part?");
  await expect(alert(page, KEPT)).toBeVisible();
};

const CERTAIN = {
  summary: "You drew a pipe that narrows, with the flow entering from the left.",
  lines: [{ text: "$v_2 > v_1$", confidence: "high" as const }],
  diagram: ["A converging pipe"],
  conflicts: [],
  saved: true,
};
const QUESTION = "Why does the pressure fall here?";

export const TURN = onHome([
  { name: "waiting", seeded: true, act: async (page) => { await page.route(ASK, () => {}); await ask(page, QUESTION); } },
  { name: "reading-doubts", seeded: true, act: async (page) => { await ask(page, QUESTION); await showTurn(page); } },
  {
    name: "reading-folded",
    seeded: true,
    act: async (page) => {
      await serveReading(page, CERTAIN, "The pipe is narrower on the right. What must the water do to get through it in the same time?");
      await ask(page, "");
      await showTurn(page);
    },
  },
  {
    name: "correcting",
    seeded: true,
    act: async (page) => {
      await ask(page, QUESTION);
      await answered(page);
      await doubtful(page).click();
      await field(page).fill("$p_2 < p_1$");
      await button(page, "Use this").scrollIntoViewIfNeeded();
    },
  },
  {
    name: "not-saved",
    seeded: true,
    act: async (page) => { await ask(page, `${QUESTION} /unsaved`); await answered(page); await expect(page.getByText("couldn't be saved")).toBeInViewport(); },
  },
  { name: "given-back", seeded: true, act: async (page) => { await ask(page, `${QUESTION} /unreadable`); await expect(alert(page, KEPT)).toBeVisible(); } },
  { name: "not-sent-card", seeded: true, act: failBehind },
  { name: "unsent-draft-card", seeded: true, act: async (page) => { await failBehind(page); await button(page, "Edit").click(); await expect(tile(page)).toBeVisible(); } },
  { name: "cut-off", seeded: true, act: async (page) => { await ask(page, `${QUESTION} /dropped`); await expect(alert(page, "Your work was sent")).toBeVisible(); } },
  {
    name: "full-size",
    seeded: true,
    act: async (page) => { await ask(page, QUESTION); await answered(page); await thumbnail(page).click(); },
  },
  { name: "loaded", act: async (page) => { await openStoredChat(page); await studentTurn(page).first().scrollIntoViewIfNeeded(); } },
  { name: "loaded-full-size", act: async (page) => { await openStoredChat(page); await thumbnail(page).first().click(); } },
]);
