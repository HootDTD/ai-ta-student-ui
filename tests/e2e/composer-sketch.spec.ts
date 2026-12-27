import { expect, test, type Page } from "@playwright/test";
import { button, expectShapes, PHOTO, photos, question, readDraft, send, sketchButton, tile } from "./support/composer";
import { resetMock } from "./support/mock";
import { signIn } from "./support/signIn";
import { board, boardReady, boxOf, closeWith, drawWithFinger, drawWithMouse, expectInkAt, FITTED, openSketch, TABLET } from "./support/whiteboard";

test.beforeEach(resetMock);

const UNATTACHED = "Draft, not attached";

async function sketchAndFinish(page: Page) {
  await openSketch(page);
  await drawWithMouse(page, [500, 400], [700, 400]);
  await closeWith(page, "Done");
}

test("W-4: Done attaches the sketch without sending, and a mouse user goes on typing", async ({ page }) => {
  await signIn(page);
  const asks: string[] = [];
  page.on("request", (request) => asks.push(request.url()));
  await sketchAndFinish(page);
  await expect(question(page)).toBeFocused();
  expect(await boxOf(tile(page))).toMatchObject({ width: 96, height: 72 });
  await expect(tile(page).locator("img")).toHaveJSProperty("complete", true);
  await expect(send(page)).toBeEnabled();
  expect(asks.filter((url) => url.endsWith("/api/ask/stream"))).toEqual([]);
});

test("W-4, W-8: letters typed straight after Ctrl+Enter all reach the text field", async ({ page }) => {
  await signIn(page);
  await openSketch(page);
  await drawWithMouse(page, [500, 400], [700, 400]);
  await page.keyboard.press("Control+Enter");
  await page.keyboard.type("Consider this problem please");
  await expect(question(page)).toHaveValue("Consider this problem please");
  await expect(tile(page)).toBeVisible();
});

test.describe("on a tablet", () => {
  test.use(TABLET);
  test("W-4: Done puts focus on the sketch, so no keyboard rises", async ({ page }) => {
    await signIn(page);
    await openSketch(page);
    await drawWithFinger(page, [300, 500], [500, 500]);
    await button(page, "Done").click();
    await expect(tile(page)).toBeFocused();
  });

  test("removing, undoing and letting the undo expire never put focus in the text field", async ({ page }) => {
    await signIn(page);
    await openSketch(page);
    await drawWithFinger(page, [300, 500], [500, 500]);
    await closeWith(page, "Done");
    await button(page, "Remove sketch").tap();
    await expect(sketchButton(page)).toBeFocused();
    await button(page, "Undo").tap();
    await expect(tile(page)).toBeFocused();
    await button(page, "Remove sketch").tap();
    await button(page, "Undo").focus();
    await expect(button(page, "Undo")).toHaveCount(0, { timeout: 8_000 });
    await expect(sketchButton(page)).toBeFocused();
  });
});

test("W-5, TL-7: the sketch reopens with its shapes, its undo history and the same clock", async ({ page }) => {
  await signIn(page);
  await sketchAndFinish(page);
  const [first] = await expectShapes(page, 1);
  await tile(page).click();
  await boardReady(page);
  await expect(button(page, "Update")).toBeVisible();
  await expectInkAt(page, FITTED);
  await drawWithMouse(page, [500, 600], [700, 600]);
  const [, second] = await expectShapes(page, 2);
  expect(second?.t0).toBeGreaterThan(first?.t1 ?? Infinity);
  await button(page, "Undo").click();
  await button(page, "Undo").click();
  await expectShapes(page, 0);
});

test("W-6: Cancel without changes leaves nothing; with changes it keeps a draft that does not make the turn sendable", async ({ page }) => {
  await signIn(page);
  await openSketch(page);
  await button(page, "Cancel").click();
  await expect(board(page)).toBeHidden();
  await expect(sketchButton(page)).toBeFocused();
  await expect(tile(page)).toHaveCount(0);

  await openSketch(page);
  await drawWithMouse(page, [500, 400], [700, 400]);
  await closeWith(page, "Cancel");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByText(UNATTACHED)).toBeVisible();
  await expect(send(page)).toBeDisabled();
});

test("W-6: Attach makes a draft part of the turn, and later edits wait for Update", async ({ page }) => {
  await signIn(page);
  await openSketch(page);
  await drawWithMouse(page, [500, 400], [700, 400]);
  await closeWith(page, "Cancel");
  await button(page, "Attach").click();
  await expect(tile(page)).toBeFocused();
  await expect(page.getByText(UNATTACHED)).toHaveCount(0);

  await tile(page).click();
  await boardReady(page);
  await drawWithMouse(page, [500, 600], [700, 600]);
  await closeWith(page, "Cancel");
  await expect(page.getByText("Edits not attached")).toBeVisible();
  await tile(page).click();
  await boardReady(page);
  await closeWith(page, "Update");
  await expect(page.getByText("Edits not attached")).toHaveCount(0);
});

test("photo help shows with photos or a drag, not with a sketch alone", async ({ page }) => {
  await signIn(page);
  const help = page.getByText("PNG/JPG up to");
  await sketchAndFinish(page);
  await expect(tile(page)).toBeVisible();
  await expect(help).toHaveCount(0);
  await photos(page).setInputFiles(PHOTO);
  await expect(help).toBeVisible();
  const [sketched, photo] = [await boxOf(tile(page)), await boxOf(page.getByRole("img", { name: "fly.png" }))];
  expect(photo.x).toBeGreaterThanOrEqual(sketched.x + sketched.width);
});

test("a tile's actions are 44 px high and keep clear of each other", async ({ page }) => {
  await signIn(page);
  await openSketch(page);
  await drawWithMouse(page, [500, 400], [700, 400]);
  await closeWith(page, "Cancel");
  const [thumbnail, attach, remove] = await Promise.all([tile(page), button(page, "Attach"), button(page, "Delete")].map(boxOf));
  expect(Math.min(attach.height, remove.height)).toBeGreaterThanOrEqual(44);
  expect(attach.x).toBeGreaterThan(thumbnail.x + thumbnail.width);
  expect(remove.x).toBeGreaterThan(attach.x + attach.width);
});

test.describe("on a phone", () => {
  test.use({ viewport: { width: 390, height: 844 } });
  test("a question long enough to scroll keeps clear of the sketch, and a short one takes no more room", async ({ page }) => {
    await signIn(page);
    const typed = await boxOf(question(page));
    await openSketch(page);
    await drawWithMouse(page, [100, 400], [300, 400]);
    await closeWith(page, "Done");
    const gap = async () => {
      const [sketched, field] = [await boxOf(tile(page)), await boxOf(question(page))];
      return { above: field.y - sketched.y - sketched.height, height: field.height };
    };
    await expect.poll(async () => (await gap()).above).toBe(8);
    expect((await gap()).height).toBe(typed.height - 8);
    await question(page).fill("Why does the block slide down the ramp?\n".repeat(30));
    expect(await question(page).evaluate((field) => field.scrollTop = field.scrollHeight)).toBeGreaterThan(0);
    expect((await gap()).above).toBe(8);
  });
});

test("W-6: a deleted draft can be undone for 6 seconds", async ({ page }) => {
  await signIn(page);
  await openSketch(page);
  await drawWithMouse(page, [500, 400], [700, 400]);
  await button(page, "Cancel").click();
  await button(page, "Delete").click();
  await expect(tile(page)).toHaveCount(0);
  await button(page, "Undo").click();
  await expect(page.getByText(UNATTACHED)).toBeVisible();

  await button(page, "Delete").click();
  await expect(button(page, "Undo")).toBeVisible();
  await page.waitForTimeout(5_000);
  await expect(button(page, "Undo")).toBeVisible();
  await expect(button(page, "Undo")).toHaveCount(0);
  expect(await readDraft(page)).toBeNull();
});

test("W-9: the attached sketch says Edit and can be removed and brought back", async ({ page }) => {
  await signIn(page);
  await sketchAndFinish(page);
  await question(page).fill("Why?");
  await expect(tile(page).getByText("Edit")).toBeVisible();
  const badge = button(page, "Remove sketch");
  const { x, y, ...face } = await boxOf(badge);
  expect(face).toEqual({ width: 24, height: 24 });
  for (const [dx, dy] of [[-9, 12], [33, 12], [12, -3], [12, 39]]) {
    const hit = await page.evaluate(([left, top]) => document.elementFromPoint(left, top)?.getAttribute("aria-label"), [x + dx, y + dy]);
    expect(hit).toBe("Remove sketch");
  }
  await badge.click();
  await expect(tile(page)).toHaveCount(0);
  await expect(question(page)).toHaveValue("Why?");
  await button(page, "Undo").click();
  await expect(button(page, "Remove sketch")).toBeVisible();
  await expect(page.getByText("Edits not attached")).toHaveCount(0);
});

test("C-10: Back keeps the drawing, and a reload brings back text and ink", async ({ page }) => {
  await signIn(page);
  await question(page).fill("Why does it slide?");
  await openSketch(page);
  await drawWithMouse(page, [500, 400], [700, 400]);
  await page.goBack();
  await expect(board(page)).toBeHidden();
  await expect(page.getByText(UNATTACHED)).toBeVisible();

  await page.reload();
  await expect(question(page)).toHaveValue("Why does it slide?");
  await expect(page.getByText(UNATTACHED)).toBeVisible();
  await tile(page).click();
  await boardReady(page);
  await expectInkAt(page, FITTED);
});

test("the text and the sketch survive a visit to Courses", async ({ page }) => {
  await signIn(page);
  await sketchAndFinish(page);
  await question(page).fill("Why does it slide?");
  await page.getByRole("button", { name: "Courses", exact: true }).click();
  await expect(question(page)).toHaveCount(0);
  await page.getByRole("button", { name: /Calculus II/ }).first().click();
  await expect(question(page)).toHaveValue("Why does it slide?");
  await expect(button(page, "Remove sketch")).toBeVisible();
});

test("signing out forgets the draft", async ({ page }) => {
  await signIn(page);
  await sketchAndFinish(page);
  await question(page).fill("Why does it slide?");
  await page.getByRole("button", { name: /menu/i }).click();
  await page.getByRole("menuitem", { name: /Sign out/ }).click();
  expect(await readDraft(page)).toBeNull();
  await signIn(page);
  await expect(question(page)).toHaveValue("");
  await expect(tile(page)).toHaveCount(0);
});

test("signing out in Apollo forgets the draft that was left in Hoot", async ({ page }) => {
  await signIn(page);
  await sketchAndFinish(page);
  await page.goto("/apollo");
  await page.getByRole("button", { name: /menu/i }).click();
  await page.getByRole("menuitem", { name: /Sign out/ }).click();
  await expect(page.getByLabel("Email")).toBeVisible();
  expect(await readDraft(page)).toBeNull();
  await signIn(page);
  await expect(sketchButton(page)).toBeVisible();
  await expect(tile(page)).toHaveCount(0);
});

test("a whiteboard that cannot be loaded says so and opens on a second try", async ({ page }) => {
  const chunks = "**/_next/static/chunks/**";
  await signIn(page);
  await page.route(chunks, (route) => route.abort());
  await sketchButton(page).click();
  const failure = page.getByRole("alert").filter({ hasText: "The whiteboard couldn't load." });
  await expect(failure).toBeVisible();
  await page.unroute(chunks);
  await button(page, "Try again").click();
  await boardReady(page);
  await expect(failure).toHaveCount(0);
});

test("switching the theme redraws the attached sketch on the new paper", async ({ page }) => {
  await signIn(page);
  await sketchAndFinish(page);
  const source = () => tile(page).locator("img").getAttribute("src");
  const light = await source();
  await page.evaluate(() => document.documentElement.classList.add("dark"));
  await expect.poll(source).not.toBe(light);
  await expect(button(page, "Remove sketch")).toBeVisible();
});
