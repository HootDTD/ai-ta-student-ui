import { expect, test } from "@playwright/test";
import { axeViolations } from "./support/axe";
import { button, question } from "./support/composer";
import { resetMock } from "./support/mock";
import { signIn } from "./support/signIn";
import { boxOf } from "./support/whiteboard";
import { answered, attachSketch, colourAt, hootTurn, openStoredChat, pressSend, reading, sendSketch, studentTurn, SUMMARY, thumbnail } from "./support/work";

test.beforeEach(resetMock);

const SKETCH = "**/api/chats/*/turns/*/sketch";
const PLACEHOLDER = "[sketched question]";

test("a stored turn shows its sketch, its spoken time and its reading, and is read only", async ({ page }) => {
  const requests: (string | undefined)[] = [];
  page.on("request", (request) => { if (request.url().endsWith("/sketch")) requests.push(request.headers().authorization); });
  await signIn(page);
  await openStoredChat(page);
  await expect(thumbnail(page)).toHaveCount(2);
  for (const picture of await thumbnail(page).locator("img").all()) await expect(picture).toHaveJSProperty("complete", true);
  expect(requests).toEqual([expect.stringMatching(/^Bearer ./), expect.stringMatching(/^Bearer ./)]);
  await expect(studentTurn(page).first()).toContainText("Spoken for 0:09");
  await expect(reading(page).first()).toContainText(SUMMARY);
  await expect(reading(page).first()).toContainText("Hard to read");
  for (const name of ["Use this", "Edit and resend", "Continue sketch"]) await expect(button(page, name)).toHaveCount(0);
  await thumbnail(page).first().click();
  await expect(page.getByRole("dialog", { name: "Your sketch" }).getByRole("img")).toBeVisible();
  await page.keyboard.press("Escape");
  await page.mouse.move(0, 0);
  expect(await axeViolations(page, ".transcript")).toEqual([]);
});

const PANEL = { light: [251, 246, 234], dark: [42, 36, 28] };

for (const theme of ["light", "dark"] as const) {
  test(`a stored sketch has the panel's paper, in the card and full size, in the ${theme} theme`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: theme });
    await signIn(page);
    await openStoredChat(page);
    const card = thumbnail(page).first();
    await expect(card.locator("img")).toHaveJSProperty("complete", true);
    const [box, picture] = [await boxOf(card), await boxOf(card.locator("img"))];
    expect(picture).toEqual(box);
    expect(await colourAt(card, [4, 4])).toEqual(PANEL[theme]);
    await card.click();
    const fullSize = page.getByRole("dialog", { name: "Your sketch" }).getByRole("img");
    await expect(page.locator(".board-dialog__window")).toHaveCSS("opacity", "1");
    expect(await colourAt(fullSize, [4, 4])).toEqual(PANEL[theme]);
  });
}

test("a sketch-only turn shows no placeholder, in the chat or in the list of chats", async ({ page }) => {
  await sendSketch(page);
  await page.reload();
  await button(page, "Sketch").click();
  await expect(reading(page)).toBeVisible();
  await expect(thumbnail(page).locator("img")).toHaveJSProperty("complete", true);
  await expect(page.getByText(PLACEHOLDER)).toHaveCount(0);
});

test("a sketch that cannot be loaded says so and can be tried again", async ({ page }) => {
  await page.route(SKETCH, (route) => route.fulfill({ status: 500, body: "failed to load sketch" }));
  await signIn(page);
  await openStoredChat(page);
  await expect(page.getByText("Your sketch couldn't be loaded.")).toHaveCount(2);
  await expect(page.getByText("failed to load sketch")).toHaveCount(0);
  await page.unroute(SKETCH);
  await button(page, "Try again").first().click();
  await expect(thumbnail(page)).toHaveCount(1);
});

test("a reloaded turn that was stored but never answered keeps its reading", async ({ page }) => {
  await attachSketch(page);
  await question(page).fill("Why? /dropped");
  await pressSend(page);
  await expect(hootTurn(page).getByRole("alert")).toBeVisible();
  await page.reload();
  await button(page, "Why? /dropped").click();
  await expect(reading(page)).toContainText(SUMMARY);
  await expect(thumbnail(page)).toBeVisible();
});

test("a typed chat loads as before", async ({ page }) => {
  await signIn(page);
  await question(page).fill("What is an improper integral? /short");
  await pressSend(page);
  await answered(page);
  await page.reload();
  await button(page, "What is an improper integral? /short").click();
  await expect(hootTurn(page)).toContainText("An improper integral is");
  await expect(reading(page)).toHaveCount(0);
  await expect(thumbnail(page)).toHaveCount(0);
});
