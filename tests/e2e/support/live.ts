import { expect, type Page } from "@playwright/test";
import { observeRequestSchema, type ObserveRequest, type Reaction } from "@/lib/inputs/contract";
import { button, question } from "./composer";
import { signIn } from "./signIn";
import { listen, openHome } from "./voice";
import { board, drawWithMouse, openSketch } from "./whiteboard";

type Reply = Omit<Reaction, "seq"> | "quiet";
type Choose = (request: ObserveRequest) => Reply | Promise<Reply>;

export const OBSERVE = "**/api/live/observe";
export const HINT = "Your arrow marks where water enters. How does the speed there compare with the narrow part?";
export const STOPPED = "Hoot stopped following. Send still works.";

export const chip = (page: Page) => page.getByRole("button", { name: /^Hoot: / });
export const hootCard = (page: Page) => page.getByRole("region", { name: "Hoot" });
/** What the student sees of a hint, not its copy for screen readers. */
export const hint = (page: Page, text = HINT) => hootCard(page).locator(".live-remark").filter({ hasText: text });
export const outline = (page: Page) => board(page).locator("[data-outlined]");
export const announced = (page: Page) => hootCard(page).getByRole("status");

export const eventStream = (event: string, data: object) => `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;

/** Answers in place of the server, and keeps what was asked. */
export async function answerLive(page: Page, choose: Choose = () => "quiet") {
  const requests: ObserveRequest[] = [];
  await page.route(OBSERVE, async (route) => {
    const request = observeRequestSchema.parse(route.request().postDataJSON());
    requests.push(request);
    const reply = await choose(request);
    const { seq } = request;
    await route.fulfill({
      contentType: "text/event-stream",
      body: reply === "quiet" ? eventStream("quiet", { seq }) : eventStream("reaction", { seq, ...reply }),
    });
  });
  return requests;
}

export const hintAt = ({ work }: ObserveRequest): Reply => ({ kind: "hint", text: HINT, target: work.ink.at(-1)?.id ?? null });

export async function follow(page: Page) {
  await chip(page).click();
  await button(page, "Follow along").click();
  await expect(chip(page)).toHaveText("Hoot: Following");
}

export async function followBoard(page: Page, choose?: Choose) {
  const requests = await answerLive(page, choose);
  await signIn(page);
  await openSketch(page);
  await follow(page);
  return requests;
}

export async function followSpeech(page: Page, words: string, choose?: Choose) {
  const requests = await answerLive(page, choose);
  await openHome(page, [words]);
  await listen(page);
  await follow(page);
  await expect(question(page)).toHaveValue(words, { timeout: 10_000 });
  return requests;
}

export async function askHoot(page: Page) {
  await drawWithMouse(page, [300, 400], [500, 400]);
  await button(page, "Ask Hoot").click();
  await expect(hint(page)).toBeVisible();
}
