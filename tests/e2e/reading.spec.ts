import { expect, test, type Page } from "@playwright/test";
import { axeViolations } from "./support/axe";
import { button, question, tile } from "./support/composer";
import { resetMock, setMock } from "./support/mock";
import { alert, answered, ASK, attachSketch, doubtful, expectShellInPlace, field, hootTurn, pressSend, reading, requestOf, sendSketch, serveReading, studentTurn, SUMMARY } from "./support/work";
import { boxOf, drawWithFinger, TABLET } from "./support/whiteboard";

test.beforeEach(resetMock);

const DIFFER = "Your words and your work differ";
const LONG = "the pressure at the inlet plus one half rho v squared equals the pressure in the throat plus the losses in the narrow section of the nozzle";
const TEX = "v_2 = \\sqrt{v_1^2 + \\frac{2}{\\rho}(p_1 - p_2) + 2 g (h_1 - h_2) - f \\frac{L}{D} v_1^2 - K v_1^2 - 2 g h_L}";
const CERTAIN = { summary: "You drew a nozzle.", lines: [{ text: "$v_2 > v_1$", confidence: "high" as const }], diagram: ["A nozzle"], conflicts: [], saved: true };
const WIDE = {
  summary: `You wrote $${TEX}$.`,
  lines: [{ text: `$${TEX}$`, confidence: "low" as const }, { text: LONG, confidence: "low" as const }, { text: "$p_2 < p_1$", confidence: "low" as const }],
  diagram: [`A nozzle labelled $${TEX}$`],
  conflicts: [`You said the speed stays the same, but you wrote $${TEX}$.`],
  saved: true,
};

async function readWide(page: Page, viewport: { width: number; height: number }) {
  await attachSketch(page);
  await page.setViewportSize(viewport);
  await serveReading(page, WIDE, "Which losses?");
  await pressSend(page);
  await answered(page);
}

test("S-2: a reading with doubts opens by itself, marks the doubtful line and typesets mathematics", async ({ page }) => {
  await sendSketch(page);
  await expect(reading(page).getByText("You said the speed goes up and the pressure goes up.")).toBeVisible();
  await expect(reading(page).getByText(DIFFER)).toBeVisible();
  await expect(reading(page).getByRole("listitem").filter({ hasText: "Hard to read" }).locator(".katex")).toBeVisible();
  await expect(reading(page).getByText("Hard to read")).toHaveCount(1);
  await expect(reading(page).getByText("A blue arrow entering from the left")).toBeVisible();
  await page.mouse.move(0, 0);
  expect(await axeViolations(page, ".transcript")).toEqual([]);
});

test("S-2: a certain reading is folded, with its summary in sight", async ({ page }) => {
  await attachSketch(page);
  await serveReading(page, CERTAIN, "Which way does it flow?");
  await pressSend(page);
  await answered(page);
  await expect(reading(page).getByText("You drew a nozzle.")).toBeVisible();
  await expect(button(page, "Details")).toHaveAttribute("aria-expanded", "false");
  await button(page, "Details").click();
  await expect(button(page, "Correct v_2 > v_1")).toBeVisible();
});

test("S-3: a corrected line resends the same turn with the corrected reading", async ({ page }) => {
  const first = await sendSketch(page);
  await expect(button(page, "Use this")).toHaveAttribute("aria-disabled", "true");
  await doubtful(page).click();
  await expect(field(page)).toBeFocused();
  await expect(field(page)).toHaveValue("$p_2 > p_1$");
  await field(page).fill("$p_2 < p_1$");
  const second = await requestOf(page, () => button(page, "Use this").click());
  expect(second).toEqual({
    ...first,
    work: { ...first.work, confirmed_reading: { lines: ["$v_2 > v_1$", "$p_2 < p_1$"], diagram: ["A converging nozzle", "A blue arrow entering from the left"] } },
  });
  await answered(page);
  await expect(reading(page).last()).toContainText("Corrected by you");
  await expect(reading(page).last().getByText(DIFFER)).toHaveCount(0);
  await expect(studentTurn(page)).toHaveCount(2);
});

for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
  test(`the shell stays in the window after a sketch turn and a correction, at ${viewport.width} px`, async ({ page }) => {
    await sendSketch(page);
    await page.setViewportSize(viewport);
    await expectShellInPlace(page);
    await doubtful(page).click();
    await field(page).fill("$p_2 < p_1$");
    await button(page, "Use this").click();
    await expect(studentTurn(page)).toHaveCount(2);
    await answered(page);
    await expectShellInPlace(page);
    await question(page).hover();
    await page.mouse.wheel(0, 600);
    await page.waitForTimeout(200);
    expect(await page.evaluate(() => scrollY)).toBe(0);
  });
}

test("the card's label stands on the line of the turn's label", async ({ page }) => {
  await sendSketch(page);
  const offset = () => page.locator(".turn[data-speaker=hoot]").evaluate((turn) => {
    const topOf = (selector: string) => turn.querySelector(selector)!.getBoundingClientRect().top;
    return Math.abs(topOf(".row__name") - topOf(".reading > .t-label"));
  });
  for (const width of [1440, 1024, 820]) {
    await page.setViewportSize({ width, height: 900 });
    await expect.poll(offset).toBeLessThanOrEqual(1);
  }
});

test("S-3: a correction that is not sent keeps the edited lines and the first answer", async ({ page }) => {
  await sendSketch(page);
  await page.route(ASK, (route) => route.abort(), { times: 1 });
  await doubtful(page).click();
  await field(page).fill("$p_2 < p_1$");
  await field(page).press("Enter");
  await expect(alert(page, "Correction not sent. Your edited lines are still here.")).toBeVisible();
  await expect(button(page, "Correct p_2 < p_1")).toBeVisible();
  await expect(studentTurn(page)).toHaveCount(1);
  await expect(hootTurn(page).locator(".prose")).toBeVisible();
  await expect(tile(page)).toHaveCount(0);

  const again = await requestOf(page, () => button(page, "Use this").click());
  expect(again.work?.confirmed_reading?.lines).toEqual(["$v_2 > v_1$", "$p_2 < p_1$"]);
  await expect(alert(page, "Correction not sent.")).toHaveCount(0);
});

test("S-3: Edit and resend copies the turn to the composer, keeps its answer and sets another draft aside", async ({ page }) => {
  await sendSketch(page);
  await question(page).fill("Something else");
  await button(page, "Edit and resend").click();
  await expect(tile(page)).toBeVisible();
  await expect(question(page)).toHaveValue("");
  await expect(question(page)).toBeFocused();
  await expect(hootTurn(page).locator(".prose")).toBeVisible();
  await button(page, "Restore").click();
  await expect(question(page)).toHaveValue("Something else");
  await expect(tile(page)).toHaveCount(0);
});

test("a line with mathematics is typeset below the field as it is typed, and Escape puts it back", async ({ page }) => {
  await sendSketch(page);
  const row = reading(page).getByRole("listitem").filter({ has: field(page) });
  await doubtful(page).click();
  await expect(row.locator("annotation")).toHaveText("p_2 > p_1");
  await field(page).fill("$p_2 < p_1$");
  await expect(row.locator("annotation")).toHaveText("p_2 < p_1");
  await field(page).press("Escape");
  await expect(field(page)).toHaveCount(0);
  await expect(doubtful(page)).toBeFocused();
  await expect(button(page, "Use this")).toHaveAttribute("aria-disabled", "true");

  await page.keyboard.press("Enter");
  await field(page).fill("");
  await expect(row.getByText("Removed")).toBeVisible();
});

for (const width of [1440, 390]) {
  test(`a wrapped line stays whole and in place while it is corrected, at ${width} px`, async ({ page }) => {
    await readWide(page, { width, height: 844 });
    const line = button(page, `Correct ${LONG}`);
    await line.scrollIntoViewIfNeeded();
    const top = async (of: ReturnType<typeof field>) => (await boxOf(of)).y - (await boxOf(reading(page))).y;
    const before = await top(line);
    await line.click();
    expect(Math.abs((await top(field(page))) - before)).toBeLessThanOrEqual(1);
    expect(await field(page).evaluate(({ scrollHeight, clientHeight }) => scrollHeight - clientHeight)).toBe(0);
    const { height } = await boxOf(field(page));
    await field(page).pressSequentially(` ${LONG}`);
    expect((await boxOf(field(page))).height).toBeGreaterThan(height);
  });
}

for (const width of [390, 320]) {
  test(`S-2: a wide formula scrolls inside its own text, at ${width} px`, async ({ page }) => {
    await readWide(page, { width, height: 844 });
    const formulas = reading(page).locator(".katex").filter({ hasText: "sqrt" });
    await expect(formulas).toHaveCount(4);
    for (const formula of await formulas.all()) {
      const scrolled = await formula.evaluate((element) => {
        const scroller = element.closest(".reading__text, .reading-line__scroller")!;
        scroller.scrollLeft = scroller.scrollWidth;
        return scroller.scrollLeft;
      });
      expect(scrolled).toBeGreaterThan(0);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
    await page.mouse.move(0, 0);
    expect(await axeViolations(page, ".transcript")).toEqual([]);
  });
}

test("an arriving answer leaves the line being corrected where it is", async ({ page }) => {
  await setMock("speed=1");
  await attachSketch(page);
  await page.setViewportSize({ width: 1440, height: 640 });
  await pressSend(page);
  await doubtful(page).click();
  const { y } = await boxOf(field(page));
  await setMock("speed=0.02");
  await answered(page);
  expect((await boxOf(field(page))).y).toBe(y);
});

test("the end of the answer stays above a composer that grows", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 640 });
  await sendSketch(page);
  const toEnd = () => page.locator(".scroller").evaluate((el) => el.scrollHeight - el.clientHeight - el.scrollTop);
  await expect.poll(toEnd).toBeLessThan(1);
  await question(page).fill("One\nTwo\nThree\nFour\nFive");
  await expect.poll(toEnd).toBeLessThan(1);
});

test.describe("on a tablet", () => {
  test.use(TABLET);

  test("a tap opens a line, a finger scrolls it, and Edit and resend raises no keyboard", async ({ page }) => {
    await attachSketch(page);
    await page.setViewportSize({ width: 390, height: 844 });
    await serveReading(page, WIDE, "Which losses?");
    await pressSend(page);
    await answered(page);
    const line = button(page, `Correct ${TEX}`);
    await line.scrollIntoViewIfNeeded();
    const { x, y } = await boxOf(line);
    await drawWithFinger(page, [x + 220, y + 20], [x + 60, y + 20]);
    await expect.poll(() => line.evaluate((element) => element.closest(".reading-line__scroller")!.scrollLeft)).toBeGreaterThan(50);
    await expect(field(page)).toHaveCount(0);
    await page.touchscreen.tap(x + 120, y + 20);
    await expect(field(page)).toHaveValue(`$${TEX}$`);
    await button(page, "Edit and resend").tap();
    await expect(tile(page)).toBeFocused();
  });
});

test("Tab reaches every control of the reading", async ({ page }) => {
  await sendSketch(page);
  await expect(reading(page)).toContainText(SUMMARY);
  await button(page, "Details").focus();
  for (const name of ["Correct v_2 > v_1", "Correct p_2 > p_1", "Use this", "Edit and resend"]) {
    await page.keyboard.press("Tab");
    await expect(button(page, name)).toBeFocused();
  }
});
