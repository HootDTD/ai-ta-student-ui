import { expect, test, type Page } from "@playwright/test";
import type { BoardEvent } from "@/lib/inputs/contract";
import { button, question, readDraft, readLog, seedDraft, send, tile } from "./support/composer";
import { resetMock, setMock } from "./support/mock";
import { signIn, signInAs } from "./support/signIn";
import { alert, answered, ASK, attachSketch, expectBackInComposer, hootTurn, KEPT, pressSend, reading, requestOf, sketch, studentTurn, SUMMARY } from "./support/work";
import { closeWith, drawWithMouse, openSketch } from "./support/whiteboard";

test.beforeEach(resetMock);

const failOnce = (page: Page, status: number | null) =>
  page.route(ASK, (route) => (status === null ? route.abort() : route.fulfill({ status, body: "Traceback" })), { times: 1 });

for (const [name, status] of [["the connection is down", null], ["the server refuses it", 500]] as const) {
  test(`C-6: a sketch turn goes back into the composer when ${name}, and Send again sends the same`, async ({ page }) => {
    await attachSketch(page);
    await question(page).fill("Why?");
    await failOnce(page, status);
    const first = await pressSend(page);
    await expect(alert(page, `Message not sent. ${KEPT}`)).toBeVisible();
    await expect(page.getByText("Traceback")).toHaveCount(0);
    await expect(studentTurn(page)).toHaveCount(0);
    expect(await requestOf(page, () => button(page, "Send again").click())).toEqual(first);
    await answered(page);
    await expect(button(page, "Send again")).toHaveCount(0);
  });
}

test("S-4: a sketch Hoot cannot read gives the turn back, with its drawing", async ({ page }) => {
  await attachSketch(page);
  const text = "Why does it slide? /unreadable";
  await question(page).fill(text);
  await pressSend(page);
  await expect(alert(page, `Hoot couldn't read this sketch. ${KEPT}`)).toBeVisible();
  await expectBackInComposer(page, text);
});

test("the notice of a turn that came back goes when its sketch is removed", async ({ page }) => {
  await attachSketch(page);
  await failOnce(page, null);
  await pressSend(page);
  await expect(alert(page, KEPT)).toBeVisible();
  await button(page, "Remove sketch").click();
  await expect(alert(page, KEPT)).toHaveCount(0);
});

test("S-5: a stream cut before the server stored the turn gives it back", async ({ page }) => {
  await attachSketch(page);
  await page.route(ASK, (route) => route.fulfill({ contentType: "text/event-stream", body: 'event: status\ndata: {"stage": "understanding", "message": "Reading"}\n\n' }));
  await pressSend(page);
  await expect(alert(page, `Hoot couldn't answer this question. ${KEPT}`)).toBeVisible();
  await expectBackInComposer(page, "");
});

test("S-5: an answer from a server that ignores the sketch is not shown", async ({ page }) => {
  await attachSketch(page);
  await page.route(ASK, (route) => route.fulfill({
    contentType: "text/event-stream",
    body: 'event: token\ndata: {"text": "Blind answer"}\n\nevent: answer\ndata: {"answer": "Blind answer", "citations": []}\n\n',
  }));
  await pressSend(page);
  await expect(alert(page, KEPT)).toBeVisible();
  await expect(page.getByText("Blind answer")).toHaveCount(0);
});

test("S-5: a stream cut after the server stored the turn shows it as sent, with no second request", async ({ page }) => {
  const asks: string[] = [];
  page.on("request", (request) => { if (request.url().endsWith("/api/ask/stream")) asks.push(request.url()); });
  await attachSketch(page);
  await question(page).fill("Why does it slide? /dropped");
  await pressSend(page);
  await expect(reading(page).getByText(SUMMARY)).toBeVisible();
  await expect(hootTurn(page).getByRole("alert")).toHaveText("Your work was sent, but the connection was lost before Hoot answered.");
  await expect(hootTurn(page).getByRole("alert")).toBeInViewport({ ratio: 1 });
  await expect(button(page, "Jump to latest ↓")).toHaveCount(0);
  await expect(studentTurn(page)).toHaveCount(1);
  await expect(tile(page)).toHaveCount(0);
  await expect(question(page)).toHaveValue("");
  await expect(button(page, "Edit and resend")).toBeVisible();
  expect(asks).toHaveLength(1);
});

test("S-5: a turn answered without a reading event is shown with the reading the server stored", async ({ page }) => {
  await attachSketch(page);
  await question(page).fill("Why does it slide? /noreading");
  await pressSend(page);
  await answered(page);
  await expect(reading(page).getByText(SUMMARY)).toBeVisible();
  await expect(page.getByRole("alert").filter({ hasText: /\S/ })).toHaveCount(0);
});

test("E-2: a failure after the reading is an error in Hoot's turn, live and after a reload", async ({ page }) => {
  await attachSketch(page);
  await question(page).fill("Why does it slide? /err");
  await pressSend(page);
  const failure = hootTurn(page).getByRole("alert");
  await expect(failure).toHaveText("Hoot could not finish this answer.");
  await expect(reading(page)).toBeVisible();
  await expect(button(page, "Continue sketch")).toBeVisible();
  await expect(tile(page)).toHaveCount(0);

  await page.reload();
  await button(page, "Why does it slide? /err").click();
  await expect(failure).toHaveText("Hoot could not finish this answer.");
  await expect(reading(page)).toBeVisible();
});

async function failBehindAnotherDraft(page: Page) {
  await setMock("speed=1");
  await attachSketch(page);
  await question(page).fill("Why does it slide? /unreadable");
  await pressSend(page);
  await question(page).fill("Something else");
  await expect(alert(page, `Hoot couldn't read this sketch. ${KEPT}`)).toBeVisible();
  await setMock("speed=0");
}

test("C-6: a turn that fails behind another draft stays as a card, and Edit sets the new words aside", async ({ page }) => {
  await failBehindAnotherDraft(page);
  await expect(question(page)).toHaveValue("Something else");
  await expect(tile(page)).toHaveCount(0);
  await expect(studentTurn(page)).toHaveCount(1);

  await button(page, "Edit").click();
  await expect(question(page)).toHaveValue("Why does it slide? /unreadable");
  await expect(question(page)).toBeFocused();
  await expect(tile(page)).toBeVisible();
  await expect(studentTurn(page)).toHaveCount(1);
  await expect(studentTurn(page)).toHaveText(/Unsent draft\s*Something else/);
  await button(page, "Restore").click();
  await expect(question(page)).toHaveValue("Something else");
  await expect(tile(page)).toHaveCount(0);
});

test("a card can be deleted: the failed turn, and a draft that was set aside", async ({ page }) => {
  await failBehindAnotherDraft(page);
  await button(page, "Edit").click();
  await expect(studentTurn(page)).toHaveText([/^Unsent draft/]);
  await button(page, "Delete").click();
  await expect(studentTurn(page)).toHaveCount(0);
  await expect(question(page)).toBeFocused();
  await expect(question(page)).toHaveValue("Why does it slide? /unreadable");
  await expect(tile(page)).toBeVisible();

  await setMock("speed=1");
  await pressSend(page);
  await question(page).fill("Something else");
  await expect(studentTurn(page)).toHaveText([/^Not sent/]);
  await button(page, "Delete").click();
  await expect(studentTurn(page)).toHaveCount(0);
  await expect(question(page)).toHaveValue("Something else");
});

test("C-6: Send again on the card sends the failed turn and leaves the new draft alone", async ({ page }) => {
  await failBehindAnotherDraft(page);
  const { question: asked, work } = await requestOf(page, () => button(page, "Send again").click());
  expect(asked).toBe("Why does it slide? /unreadable");
  expect(work?.ink).toHaveLength(1);
  await expect(question(page)).toHaveValue("Something else");
  await expect(studentTurn(page)).toHaveText([/^Not sent/]);
  await expect(alert(page, KEPT)).toBeVisible();
});

test("C-6: a turn that fails under an open board leaves the new drawing alone", async ({ page }) => {
  await setMock("speed=1");
  await attachSketch(page);
  await question(page).fill("/unreadable");
  await pressSend(page);
  await openSketch(page);
  await expect(page.getByText(`Hoot couldn't read this sketch. ${KEPT}`)).toBeAttached();
  await drawWithMouse(page, [500, 500], [700, 500]);
  await drawWithMouse(page, [500, 600], [700, 600]);
  await closeWith(page, "Done");
  expect(await readLog(page)).toHaveLength(2);
  await expect(button(page, "Send again")).toBeVisible();
});

test("a turn that failed while Courses was open is in the composer on the way back", async ({ page }) => {
  await setMock("speed=1");
  await attachSketch(page);
  await question(page).fill("Why? /unreadable");
  await pressSend(page);
  await page.getByRole("button", { name: "Courses", exact: true }).click();
  await page.waitForTimeout(2_500);
  await page.getByRole("button", { name: /Calculus II/ }).first().click();
  await expect(alert(page, KEPT)).toBeVisible();
  await expect(question(page)).toHaveValue("Why? /unreadable");
  await expect(tile(page)).toBeVisible();
});

test("E-1: a sketch with too many shapes says so and keeps the turn", async ({ page }) => {
  const shape = { kind: "rect", color: "ink", width: "fine", t0: 0, t1: 0, carried: false, x: 0, y: 0, w: 40, h: 40 } as const;
  await seedDraft(page, Array.from({ length: 2_001 }, (_, index): BoardEvent => ({ t: 0, op: "add", shape: { ...shape, id: `k${index}` } })));
  await signIn(page);
  await button(page, "Attach").click();
  await send(page).click();
  await expect(alert(page, "This sketch has too many shapes to send. Remove it and start a new one.")).toBeVisible();
  await expect(button(page, "Send again")).toHaveCount(0);
  await expect(tile(page)).toBeVisible();
  expect(await readLog(page)).toHaveLength(2_001);
});

test("signing out forgets what was set aside", async ({ page }) => {
  await failBehindAnotherDraft(page);
  await page.getByRole("button", { name: /menu/i }).click();
  await page.getByRole("menuitem", { name: /Sign out/ }).click();
  await signIn(page);
  await expect(studentTurn(page)).toHaveCount(0);
  await expect(question(page)).toHaveValue("");
});

test("a turn that fails after its student signed out is not given to the next one", async ({ page }) => {
  await attachSketch(page);
  const { promise: signedOut, resolve: letItFail } = Promise.withResolvers<void>();
  await page.route(ASK, async (route) => {
    await signedOut;
    await route.fulfill({ status: 503 });
  }, { times: 1 });
  await pressSend(page);
  await page.getByRole("button", { name: /menu/i }).click();
  await page.getByRole("menuitem", { name: /Sign out/ }).click();
  await signInAs(page, "noah@hoot.test");
  await question(page).fill("What is a limit?");
  await expect(send(page)).toBeDisabled();
  const failed = page.waitForResponse(ASK);
  letItFail();
  await failed;
  // Send opens once the page has dealt with the failure. `Response.finished()` would not do: it never settles when the request fails after its headers.
  await expect(send(page)).toBeEnabled();
  await expect(studentTurn(page)).toHaveCount(0);
  await expect(tile(page)).toHaveCount(0);
  expect(await readDraft(page)).toBeNull();
  // Right after a sign-in the chat still fades in and would show a returned turn late, so look again beside this student's own.
  await send(page).click();
  await answered(page);
  await expect(studentTurn(page)).toHaveText([/What is a limit\?/]);
});

test("a second sketch turn waits until the first is answered", async ({ page }) => {
  await setMock("speed=1");
  await attachSketch(page);
  await pressSend(page);
  await sketch(page);
  await question(page).press("Control+Enter");
  await expect(tile(page)).toBeVisible();
  await expect(studentTurn(page)).toHaveCount(1);
  await setMock("speed=0");
  await answered(page);
  await pressSend(page);
  await expect(studentTurn(page)).toHaveCount(2);
});
