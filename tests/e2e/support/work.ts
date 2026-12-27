import { expect, type Locator, type Page } from "@playwright/test";
import { askRequestSchema, type Interpretation } from "@/lib/inputs/contract";
import { button, question, send, tile } from "./composer";
import { signIn } from "./signIn";
import { type Point } from "./pointer";
import { boardReady, closeWith, drawWithMouse, expectInkAt, FITTED, openSketch } from "./whiteboard";

export const ASK = "**/api/ask/stream";
export const KEPT = "Your sketch and explanation are still here.";
export const SUMMARY = "You drew a converging nozzle with flow entering from the left";

export const studentTurn = (page: Page) => page.locator(".turn[data-speaker=student]");
export const hootTurn = (page: Page) => page.locator(".turn[data-speaker=hoot] .row__body");
export const reading = (page: Page) => page.getByRole("group", { name: "What Hoot read" });
export const alert = (page: Page, text: string) => page.getByRole("alert").filter({ hasText: text });
export const thumbnail = (page: Page) => button(page, "Open sketch full size");
export const doubtful = (page: Page) => button(page, "Correct p_2 > p_1");
export const field = (page: Page) => page.getByRole("textbox", { name: "Correct this line" });

export async function sketch(page: Page) {
  await openSketch(page);
  await drawWithMouse(page, [500, 400], [700, 400]);
  await closeWith(page, "Done");
}

export async function attachSketch(page: Page) {
  await signIn(page);
  await sketch(page);
}

/** What the next request carries, checked against the contract. */
export async function requestOf(page: Page, act: () => Promise<unknown>) {
  const request = page.waitForRequest(ASK);
  await act();
  return askRequestSchema.parse((await request).postDataJSON());
}

export const pressSend = (page: Page) => requestOf(page, () => send(page).click());

export async function answered(page: Page) {
  await expect(hootTurn(page).last()).not.toHaveAttribute("aria-busy");
  await expect(hootTurn(page).last().locator(".prose")).toBeVisible();
}

export async function sendSketch(page: Page) {
  await attachSketch(page);
  const request = await pressSend(page);
  await answered(page);
  return request;
}

/** Answers the next turns with this reading, whole and at once. */
export const serveReading = (page: Page, interpretation: Interpretation, answer: string) =>
  page.route(ASK, (route) => route.fulfill({
    contentType: "text/event-stream",
    body: [["interpretation", interpretation], ["answer", { answer, citations: [] }]]
      .map(([event, data]) => `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`).join(""),
  }));

/** The colour on the screen at a point of the element, as [red, green, blue]. */
export async function colourAt(locator: Locator, [x, y]: Point): Promise<number[]> {
  const shot = (await locator.screenshot({ animations: "disabled" })).toString("base64");
  return locator.page().evaluate(async ({ shot, x, y }) => {
    const bitmap = await createImageBitmap(await (await fetch(`data:image/png;base64,${shot}`)).blob());
    const context = new OffscreenCanvas(bitmap.width, bitmap.height).getContext("2d")!;
    context.drawImage(bitmap, 0, 0);
    return Array.from(context.getImageData(x, y, 1, 1).data.slice(0, 3));
  }, { shot, x, y });
}

/** The shell fills the window and only its scroller scrolls. */
export const expectShellInPlace = (page: Page) =>
  expect.poll(() => page.evaluate(() => document.documentElement.scrollHeight - innerHeight)).toBe(0);

export async function expectBackInComposer(page: Page, text: string) {
  await expect(studentTurn(page)).toHaveCount(0);
  await expect(question(page)).toHaveValue(text);
  await expect(button(page, "Remove sketch")).toBeVisible();
  await expect(send(page)).toBeEnabled();
  await tile(page).click();
  await boardReady(page);
  await expectInkAt(page, FITTED);
}

/** The mock's seeded chat with a sketch and speech, and a sketch alone. */
export async function openStoredChat(page: Page) {
  await page.getByRole("button", { name: "Open sidebar" }).or(button(page, "Chats")).first().waitFor();
  if (!(await button(page, "Chats").isVisible())) await button(page, "Open sidebar").click();
  await button(page, "Chats").click();
  await page.getByRole("searchbox").fill("water enters");
  await page.getByRole("button", { name: /^water enters here/ }).click();
  await expect(reading(page)).toHaveCount(2);
}
