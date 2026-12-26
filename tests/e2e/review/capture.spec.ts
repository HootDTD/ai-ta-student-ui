import { expect, test, type Page } from "@playwright/test";
import { button, question, seedDraft, send, tile } from "../support/composer";
import { resetMock } from "../support/mock";
import { between, draw, openPen } from "../support/pointer";
import { FORTY_SHAPES } from "../support/shapes";
import { signIn } from "../support/signIn";
import { centerOf, canvas, closeWith, drawRect, openSketch, writeText } from "../support/whiteboard";

type State = { surface: string; name: string; seeded?: boolean; act: (page: Page) => Promise<void> };

const LAYOUTS = [
  { size: "1440x900", use: { viewport: { width: 1440, height: 900 } } },
  { size: "820x1180", use: { viewport: { width: 820, height: 1180 }, hasTouch: true, isMobile: true } },
  { size: "390x844", use: { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true } },
];

const onBoard = (...names: string[]) => async (page: Page) => {
  await openSketch(page);
  for (const name of names) await button(page, name).click();
};

const drawBox = async (page: Page) => {
  const [x, y] = await centerOf(canvas(page));
  await drawRect(page, [x - 90, y - 50], [x + 90, y + 50]);
};

const answered = async (page: Page) => {
  const answer = page.locator(".turn[data-speaker=hoot] .row__body");
  await expect(answer).not.toHaveAttribute("aria-busy");
  await page.locator(".turn[data-speaker=student]").scrollIntoViewIfNeeded();
};

const STATES: State[] = [
  { surface: "board", name: "empty", act: onBoard() },
  { surface: "board", name: "forty-shapes", seeded: true, act: onBoard() },
  { surface: "board", name: "selection", act: async (page) => { await openSketch(page); await drawBox(page); await page.keyboard.press("v"); } },
  { surface: "board", name: "colour", seeded: true, act: onBoard("Colour") },
  { surface: "board", name: "variants", seeded: true, act: onBoard("Select", "Select") },
  { surface: "board", name: "more", seeded: true, act: onBoard("More") },
  { surface: "board", name: "shortcuts", seeded: true, act: onBoard("More", "Keyboard shortcuts") },
  { surface: "board", name: "text", act: async (page) => { await openSketch(page); await writeText(page, await centerOf(canvas(page)), "F = ma"); } },
  {
    surface: "board",
    name: "pencil-chip",
    act: async (page) => {
      await openSketch(page);
      const [x, y] = await centerOf(canvas(page));
      await draw(await openPen(page), between([x - 80, y], [x + 80, y + 40], 8));
    },
  },
  { surface: "composer", name: "empty", act: async () => {} },
  { surface: "composer", name: "attached", seeded: true, act: (page) => button(page, "Attach").click() },
  { surface: "composer", name: "draft", seeded: true, act: (page) => expect(tile(page)).toBeVisible() },
  {
    surface: "composer",
    name: "edits-not-attached",
    seeded: true,
    act: async (page) => {
      await button(page, "Attach").click();
      await tile(page).click();
      await drawBox(page);
      await closeWith(page, "Cancel");
    },
  },
  {
    surface: "composer",
    name: "removed",
    seeded: true,
    act: (page) => button(page, "Delete").click(),
  },
  {
    surface: "composer",
    name: "long-question",
    seeded: true,
    act: async (page) => {
      await button(page, "Attach").click();
      await question(page).fill("Why does the pressure fall where the pipe narrows?\n".repeat(30));
      await question(page).evaluate((field) => { field.scrollTop = 200; });
    },
  },
  { surface: "turn", name: "sketch", seeded: true, act: async (page) => { await button(page, "Attach").click(); await send(page).click(); await answered(page); } },
  {
    surface: "turn",
    name: "sketch-only",
    seeded: true,
    act: async (page) => { await button(page, "Attach").click(); await question(page).fill(""); await send(page).click(); await answered(page); },
  },
  {
    surface: "turn",
    name: "not-answered",
    seeded: true,
    act: async (page) => {
      await button(page, "Attach").click();
      await question(page).fill("Why does the pressure fall here? /unreadable");
      await send(page).click();
      await expect(page.getByRole("alert").filter({ hasText: "still here" })).toBeVisible();
    },
  },
];

async function settled(page: Page, path: string) {
  await expect(async () => {
    const before = await page.screenshot({ animations: "disabled", caret: "hide" });
    await page.waitForTimeout(200);
    expect((await page.screenshot({ path, animations: "disabled", caret: "hide" })).equals(before)).toBe(true);
  }).toPass({ intervals: [0], timeout: 10_000 });
}

test.beforeEach(resetMock);

for (const { size, use } of LAYOUTS) {
  for (const theme of ["light", "dark"] as const) {
    test.describe(`${size} ${theme}`, () => {
      test.use({ ...use, colorScheme: theme });
      for (const { surface, name, seeded, act } of STATES) {
        test(`${surface} ${name}`, async ({ page }) => {
          if (seeded) await seedDraft(page, FORTY_SHAPES, "Why does the pressure fall here?");
          await signIn(page);
          await act(page);
          await settled(page, `test-results/review/${surface}/${name}-${size}-${theme}.png`);
        });
      }
    });
  }
}
