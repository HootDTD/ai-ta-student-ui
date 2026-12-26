import { expect, test, type Page } from "@playwright/test";
import { button, question, seedDraft, send, tile } from "../support/composer";
import { resetMock, setMock } from "../support/mock";
import { between, draw, openPen } from "../support/pointer";
import { FORTY_SHAPES } from "../support/shapes";
import { signIn } from "../support/signIn";
import { alert, answered, ASK, doubtful, field, KEPT, openStoredChat, serveReading, studentTurn, thumbnail } from "../support/work";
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
  { surface: "turn", name: "waiting", seeded: true, act: async (page) => { await page.route(ASK, () => {}); await ask(page, QUESTION); } },
  { surface: "turn", name: "reading-doubts", seeded: true, act: async (page) => { await ask(page, QUESTION); await showTurn(page); } },
  {
    surface: "turn",
    name: "reading-folded",
    seeded: true,
    act: async (page) => {
      await serveReading(page, CERTAIN, "The pipe is narrower on the right. What must the water do to get through it in the same time?");
      await ask(page, "");
      await showTurn(page);
    },
  },
  {
    surface: "turn",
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
    surface: "turn",
    name: "not-saved",
    seeded: true,
    act: async (page) => { await ask(page, `${QUESTION} /unsaved`); await answered(page); await expect(page.getByText("couldn't be saved")).toBeInViewport(); },
  },
  { surface: "turn", name: "given-back", seeded: true, act: async (page) => { await ask(page, `${QUESTION} /unreadable`); await expect(alert(page, KEPT)).toBeVisible(); } },
  { surface: "turn", name: "not-sent-card", seeded: true, act: failBehind },
  { surface: "turn", name: "unsent-draft-card", seeded: true, act: async (page) => { await failBehind(page); await button(page, "Edit").click(); await expect(tile(page)).toBeVisible(); } },
  { surface: "turn", name: "cut-off", seeded: true, act: async (page) => { await ask(page, `${QUESTION} /dropped`); await expect(alert(page, "Your work was sent")).toBeVisible(); } },
  {
    surface: "turn",
    name: "full-size",
    seeded: true,
    act: async (page) => { await ask(page, QUESTION); await answered(page); await thumbnail(page).click(); },
  },
  { surface: "turn", name: "loaded", act: async (page) => { await openStoredChat(page); await studentTurn(page).first().scrollIntoViewIfNeeded(); } },
  { surface: "turn", name: "loaded-full-size", act: async (page) => { await openStoredChat(page); await thumbnail(page).first().click(); } },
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
