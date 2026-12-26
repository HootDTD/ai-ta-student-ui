import { expect, test, type Page } from "@playwright/test";
import { askRequestSchema } from "@/lib/inputs/contract";
import { button, PHOTO, photos, question, readDraft, send, sketchButton, tile } from "./support/composer";
import { resetMock, setMock } from "./support/mock";
import { signIn } from "./support/signIn";
import { boardReady, boxOf, closeWith, drawWithMouse, expectInkAt, openSketch } from "./support/whiteboard";

test.beforeEach(resetMock);

const studentTurn = (page: Page) => page.locator(".turn[data-speaker=student]");
const answer = (page: Page) => page.locator(".turn[data-speaker=hoot] .row__body");
const alert = (page: Page, text: string) => page.getByRole("alert").filter({ hasText: text });

async function attachSketch(page: Page) {
  await signIn(page);
  await openSketch(page);
  await drawWithMouse(page, [500, 400], [700, 400]);
  await closeWith(page, "Done");
}

async function pressSend(page: Page) {
  const request = page.waitForRequest("**/api/ask/stream");
  await send(page).click();
  return askRequestSchema.parse((await request).postDataJSON());
}

async function expectBackInComposer(page: Page, text: string) {
  await expect(studentTurn(page)).toHaveCount(0);
  await expect(question(page)).toHaveValue(text);
  await expect(button(page, "Remove sketch")).toBeVisible();
  await expect(send(page)).toBeEnabled();
  await tile(page).click();
  await boardReady(page);
  await expectInkAt(page, [720, 440]);
}

test("a sketch alone is sent with its ink, shown in the turn and answered", async ({ page }) => {
  await attachSketch(page);
  const { question: asked, work } = await pressSend(page);
  expect(asked).toBe("");
  expect(work).toMatchObject({ speech: [], ink: [{ kind: "ink", removed_at: null }], confirmed_reading: null });
  expect(work?.sketch?.width).toBeGreaterThan(0);

  const sent = studentTurn(page).getByRole("img", { name: "Your sketch" });
  await expect(sent).toHaveJSProperty("complete", true);
  expect((await boxOf(sent)).width).toBeGreaterThan(100);
  await expect(answer(page)).not.toHaveAttribute("aria-busy");
  await expect(answer(page)).not.toBeEmpty();
  await expect(tile(page)).toHaveCount(0);
  await expect(send(page)).toBeDisabled();
  expect(await readDraft(page)).toBeNull();
});

test("text, a photo and a sketch go together, and the next question carries no sketch", async ({ page }) => {
  await attachSketch(page);
  await question(page).fill("Why does it slide?");
  await photos(page).setInputFiles(PHOTO);
  await expect(page.getByRole("img", { name: "fly.png" })).toBeVisible();
  const first = await pressSend(page);
  expect(first).toMatchObject({ question: "Why does it slide?", attachments: [{ name: "fly.png" }] });
  expect(first.work?.sketch).not.toBeNull();
  await expect(studentTurn(page)).toContainText("Why does it slide?");
  await expect(answer(page)).not.toHaveAttribute("aria-busy");

  await question(page).fill("And then?");
  expect(await pressSend(page)).not.toHaveProperty("work");
});

test("the wait says that Hoot is reading the work", async ({ page }) => {
  await setMock("speed=0.5");
  await attachSketch(page);
  await pressSend(page);
  await expect(answer(page)).toContainText("Reading your work");
});

for (const [what, word, notice] of [
  ["cannot be read", "/unreadable", "The sketch could not be read."],
  ["is refused", "/http 500", "Hoot couldn't answer this."],
  ["is cut off before Hoot begins", "/dropped", "Hoot couldn't answer this."],
]) {
  test(`a sketch turn that ${what} goes back into the composer`, async ({ page }) => {
    await attachSketch(page);
    const text = `Why does it slide? ${word}`;
    await question(page).fill(text);
    await pressSend(page);
    await expect(alert(page, `${notice} Your sketch is still here.`)).toBeVisible();
    await expectBackInComposer(page, text);
  });
}

test("a sketch turn that fails while the connection is down goes back into the composer", async ({ page }) => {
  await attachSketch(page);
  await page.route("**/api/ask/stream", (route) => route.abort());
  await send(page).click();
  await expect(alert(page, "Hoot couldn't answer this. Your sketch is still here.")).toBeVisible();
  await expectBackInComposer(page, "");
});

test("a failed turn stays in the chat when another draft was begun meanwhile", async ({ page }) => {
  await setMock("speed=1");
  await attachSketch(page);
  await question(page).fill("Why does it slide? /unreadable");
  await pressSend(page);
  await question(page).fill("Something else");
  await expect(alert(page, "The sketch could not be read.")).toBeVisible();
  await expect(studentTurn(page).getByRole("img", { name: "Your sketch" })).toBeVisible();
  await expect(question(page)).toHaveValue("Something else");
  await expect(tile(page)).toHaveCount(0);
});

test("a failure after the answer began is shown in the turn, which is not sent back", async ({ page }) => {
  await attachSketch(page);
  await question(page).fill("Why does it slide? /err");
  await pressSend(page);
  await expect(answer(page).getByRole("alert")).toBeVisible();
  await expect(studentTurn(page)).toHaveCount(1);
  await expect(question(page)).toHaveValue("");
  await expect(sketchButton(page)).toBeVisible();
  await expect(tile(page)).toHaveCount(0);
});

test("the report names a turn that was only a sketch", async ({ page }) => {
  await page.addInitScript(() => { window.print = () => {}; });
  await attachSketch(page);
  await pressSend(page);
  await expect(answer(page)).not.toHaveAttribute("aria-busy");
  await page.getByRole("button", { name: /menu/i }).click();
  const opened = page.waitForEvent("popup");
  await page.getByRole("menuitem", { name: /report/i }).click();
  await expect((await opened).getByText("Sketch (no typed text)")).toHaveCount(2);
});
