import { expect, test } from "@playwright/test";
import { axeViolations } from "./support/axe";
import { button, PHOTO, photos, question, readDraft, send, sketchButton, tile } from "./support/composer";
import { resetMock, setMock } from "./support/mock";
import { signIn } from "./support/signIn";
import { answered, attachSketch, hootTurn, pressSend, reading, requestOf, sendSketch, studentTurn, SUMMARY, thumbnail } from "./support/work";
import { board, boardReady, boxOf, closeWith, drawWithMouse, expectInkAt, FITTED, openSketch } from "./support/whiteboard";

test.beforeEach(resetMock);

test("B-4, TL-5, S-8: a sketch alone is sent with its ink, shown in the turn and answered", async ({ page }) => {
  const { question: asked, attachments, work } = await sendSketch(page);
  expect([asked, attachments]).toEqual(["", []]);
  expect(work).toMatchObject({ speech: [], ink: [{ kind: "ink", color: "ink", text: null, removed_at: null, carried: false }], confirmed_reading: null });
  expect(work?.sketch?.width).toBeGreaterThan(0);
  await expect(thumbnail(page).locator("img")).toHaveJSProperty("complete", true);
  expect((await boxOf(thumbnail(page))).width).toBeGreaterThan(100);
  await expect(tile(page)).toHaveCount(0);
  await expect(send(page)).toBeDisabled();
  expect(await readDraft(page)).toBeNull();
});

test("P-6: the request holds the turn and nothing else", async ({ page }) => {
  await attachSketch(page);
  await question(page).fill("Why?");
  const body = page.waitForRequest("**/api/ask/stream");
  await send(page).click();
  const sent = (await body).postDataJSON();
  expect(Object.keys(sent).sort()).toEqual(["attachments", "chat_id", "question", "search_space_id", "work"]);
  expect(Object.keys(sent.work).sort()).toEqual(["confirmed_reading", "ink", "sketch", "speech"]);
  expect(Object.keys(sent.work.ink[0]).sort()).toEqual(["bbox", "carried", "color", "id", "kind", "removed_at", "t0", "t1", "text"]);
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
  await expect(studentTurn(page).getByRole("img", { name: "fly.png" })).toBeVisible();
  await answered(page);

  await question(page).fill("And then?");
  expect(await pressSend(page)).not.toHaveProperty("work");
  await expect(hootTurn(page)).toHaveCount(2);
  await answered(page);
  await expect(reading(page)).toHaveCount(1);
});

test("S-1, S-2: the wait says Hoot is reading the work, and the reading stands above the answer before it arrives", async ({ page }) => {
  await setMock("speed=1");
  await attachSketch(page);
  await pressSend(page);
  await expect(hootTurn(page).locator(".wait__line")).toContainText("Reading your work");
  await expect(hootTurn(page).locator(".wait__trail")).toHaveText("Reading");
  await expect(reading(page).getByText(SUMMARY)).toBeVisible();
  await expect(hootTurn(page).locator(".hoot-wait")).toBeVisible();
  await expect(hootTurn(page)).toContainText("Searching course materials");
  await setMock("speed=0");
  await answered(page);
  const [read, answer] = [await boxOf(reading(page)), await boxOf(hootTurn(page).locator(".prose"))];
  expect(answer.y).toBeGreaterThanOrEqual(read.y + read.height);
});

test("S-1: after 20 seconds the wait for a sketch says that Hoot is still working", async ({ page }) => {
  await attachSketch(page);
  const released = Promise.withResolvers<void>();
  await page.route("**/api/ask/stream", async (route) => { await released.promise; await route.continue(); });
  await page.clock.install();
  await send(page).click();
  await expect(hootTurn(page)).toContainText("Thinking");
  await page.clock.runFor(19_000);
  await expect(page.getByText("Still working")).toHaveCount(0);
  await page.clock.runFor(2_000);
  await expect(page.getByText("Still working")).toBeVisible();
  released.resolve();
});

test("C-8: the sent sketch opens full size and closes back to where it was", async ({ page }) => {
  await sendSketch(page);
  await thumbnail(page).click();
  const viewer = page.getByRole("dialog", { name: "Your sketch" });
  await expect(viewer.getByRole("img", { name: "Your sketch" })).toBeVisible();
  await expect(viewer.locator(".board-dialog__window")).toHaveCSS("opacity", "1");
  expect(await axeViolations(page)).toEqual([]);
  await page.keyboard.press("Escape");
  await expect(viewer).toHaveCount(0);
  await expect(thumbnail(page)).toBeFocused();

  await thumbnail(page).click();
  await viewer.getByRole("img", { name: "Your sketch" }).click();
  await expect(viewer).toBeVisible();
  await page.mouse.click(8, 450);
  await expect(viewer).toHaveCount(0);

  await thumbnail(page).click();
  await button(page, "Close").click();
  await expect(viewer).toHaveCount(0);
  await expect(thumbnail(page)).toBeFocused();
});

for (const [name, from, to] of [["flat", [300, 400], [1100, 400]], ["upright", [700, 200], [700, 700]]] as const) {
  test(`C-8: a long ${name} line is shown as a drawing, not a sliver`, async ({ page }) => {
    await signIn(page);
    await openSketch(page);
    await drawWithMouse(page, from, to);
    await closeWith(page, "Done");
    await pressSend(page);
    const { width, height } = await boxOf(thumbnail(page));
    expect(Math.round(Math.min(width, height))).toBeGreaterThanOrEqual(72);
    expect(height).toBeLessThanOrEqual(288);
  });
}

test("C-8: Continue sketch opens the sent shapes, carried and on a new clock, and keeps the typed question", async ({ page }) => {
  await sendSketch(page);
  await question(page).fill("Like this?");
  await button(page, "Continue sketch").click();
  await boardReady(page);
  await expect(button(page, "Done")).toBeVisible();
  await expectInkAt(page, FITTED);
  await drawWithMouse(page, [500, 600], [700, 600]);
  await closeWith(page, "Done");
  const { question: asked, work } = await pressSend(page);
  expect(asked).toBe("Like this?");
  expect(work?.ink).toMatchObject([{ carried: true, t0: 0, t1: 0 }, { carried: false }]);
  expect(work?.ink[1]?.t0).toBeLessThan(10_000);
});

test("C-8, W-6: Continue sketch leaves nothing behind when it is cancelled without a change", async ({ page }) => {
  await sendSketch(page);
  await question(page).fill("Like this?");
  await button(page, "Continue sketch").click();
  await boardReady(page);
  await closeWith(page, "Cancel");
  await expect(button(page, "Continue sketch")).toBeFocused();
  await expect(tile(page)).toHaveCount(0);
  await expect(question(page)).toHaveValue("Like this?");

  await button(page, "Continue sketch").click();
  await boardReady(page);
  await drawWithMouse(page, [500, 600], [700, 600]);
  await closeWith(page, "Cancel");
  await expect(page.getByText("Draft, not attached")).toBeVisible();
});

test("C-8: Continue sketch sets aside a draft that has its own drawing", async ({ page }) => {
  await sendSketch(page);
  await openSketch(page);
  await drawWithMouse(page, [500, 500], [700, 500]);
  await closeWith(page, "Cancel");
  await button(page, "Continue sketch").click();
  await boardReady(page);
  await closeWith(page, "Cancel");
  await expect(studentTurn(page).getByText("Sketch, not attached")).toBeVisible();
  await expect(tile(page)).toHaveCount(0);
  await button(page, "Restore").click();
  await expect(page.getByText("Draft, not attached")).toBeVisible();
  await expect(studentTurn(page)).toHaveCount(1);
});

test("C-10: a drawing that was still being loaded does not come back after Send", async ({ page }) => {
  await signIn(page);
  await openSketch(page);
  await drawWithMouse(page, [500, 400], [700, 400]);
  await closeWith(page, "Cancel");
  await question(page).fill("Why?");
  expect((await readDraft(page))?.text).toBe("Why?");

  const released = Promise.withResolvers<void>();
  await page.route("**/_next/static/chunks/**", async (route) => {
    const response = await route.fetch();
    if ((await response.text()).includes("hoot_keep_tool")) await released.promise;
    await route.fulfill({ response });
  });
  await page.reload();
  await expect(question(page)).toHaveValue("Why?");
  await expect(tile(page)).toHaveCount(0);
  expect(await pressSend(page)).not.toHaveProperty("work");
  await answered(page);
  released.resolve();
  await openSketch(page);
  await expect(tile(page)).toHaveCount(0);
});

test("a removal cannot be undone once another turn was sent", async ({ page }) => {
  await attachSketch(page);
  await question(page).fill("Why?");
  await button(page, "Remove sketch").click();
  await expect(button(page, "Undo")).toBeVisible();
  await pressSend(page);
  await expect(button(page, "Undo")).toHaveCount(0);
});

test("the empty chat offers the whiteboard", async ({ page }) => {
  await signIn(page);
  await button(page, "Sketch it").click();
  await boardReady(page);
  await button(page, "Cancel").click();
  await expect(board(page)).toBeHidden();
  await expect(button(page, "Sketch it")).toBeFocused();
});

test("a turn that could not be stored is answered and says so", async ({ page }) => {
  await attachSketch(page);
  await question(page).fill("Why does it slide? /unsaved");
  await pressSend(page);
  await answered(page);
  await expect(hootTurn(page).getByRole("status")).toHaveText("Your sketch couldn't be saved with this chat. It won't be here when you open the chat again.");
  await expect(hootTurn(page).getByRole("status")).toBeInViewport({ ratio: 1 });
  await expect(button(page, "Jump to latest ↓")).toHaveCount(0);
  await expect(hootTurn(page).getByRole("alert")).toHaveCount(0);
  await expect(sketchButton(page)).toBeVisible();
});

test("a correction of a turn is a second request that keeps the composer", async ({ page }) => {
  await sendSketch(page);
  await question(page).fill("Something else");
  await button(page, "Correct v_2 > v_1").click();
  await page.keyboard.type(" ");
  await requestOf(page, () => page.keyboard.press("Enter"));
  await expect(question(page)).toHaveValue("Something else");
});
