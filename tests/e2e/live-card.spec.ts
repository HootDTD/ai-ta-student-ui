import { expect, test, type Page } from "@playwright/test";
import { button, question, sketchButton } from "./support/composer";
import { answerLive, askHoot, chip, follow, followBoard, followSpeech, HINT, hint, hintAt, hootCard, OBSERVE, STOPPED } from "./support/live";
import { resetMock } from "./support/mock";
import { signIn } from "./support/signIn";
import { composer, fakeMicrophone, listen, openHome } from "./support/voice";
import { boxOf, canvas, centerOf, closeWith, drawWithMouse, openSketch, TABLET } from "./support/whiteboard";

test.use({ launchOptions: fakeMicrophone("tone-bursts.wav") });
test.beforeEach(resetMock);

const words = (page: Page) => hootCard(page).getByRole("button", { name: HINT });

test("a failure with a hint open takes the hint away and says only that Hoot stopped (T-3)", async ({ page }) => {
  await followBoard(page, hintAt);
  await askHoot(page);
  await page.route(OBSERVE, (route) => route.abort());
  await button(page, "Ask Hoot").click();
  await expect(chip(page)).toHaveText("Hoot: Not following");
  await expect(hootCard(page).locator("p:visible")).toHaveText([STOPPED, STOPPED]);
  await expect(button(page, "Dismiss hint")).toHaveCount(0);
});

test("stopping Hoot from the composer by keyboard moves focus to the question", async ({ page }) => {
  await followBoard(page);
  await drawWithMouse(page, [300, 400], [500, 400]);
  await closeWith(page, "Done");
  await chip(page).press("Enter");
  await expect(hootCard(page)).toHaveCount(0);
  await expect(question(page)).toBeFocused();
});

test("the owl stays still while the word changes", async ({ page }) => {
  const released = Promise.withResolvers<void>();
  await followBoard(page, async (request) => {
    await released.promise;
    return hintAt(request);
  });
  await drawWithMouse(page, [300, 400], [500, 400]);
  const following = await boxOf(chip(page));
  await button(page, "Ask Hoot").click();
  await expect(chip(page)).toHaveText("Hoot: Thinking");
  expect(await boxOf(chip(page))).toEqual(following);
  released.resolve();
  await expect(chip(page)).toHaveText("Hoot: Replying");
  expect(await boxOf(chip(page))).toEqual(following);
});

test("beside a wide paper the X belongs to the hint and Ask Hoot is alone below", async ({ page }) => {
  await followBoard(page, hintAt);
  await askHoot(page);
  await expect(words(page)).toHaveCount(0);
  await expect(hint(page).locator("..")).toHaveCSS("transform", "none");
  const [text, ask] = [await boxOf(hint(page)), await boxOf(button(page, "Ask Hoot"))];
  const [x, y] = await centerOf(button(page, "Dismiss hint"));
  expect(x).toBeGreaterThan(text.x + text.width);
  expect(Math.abs(y - (text.y + 11))).toBeLessThan(1);
  expect(ask.y).toBeGreaterThanOrEqual(text.y + text.height);
  expect(ask.width).toBe((await boxOf(button(page, "Ask Hoot").locator(".link"))).width + 16);
});

test("the X in the composer is directly left of Ask Hoot", async ({ page }) => {
  await followSpeech(page, "water enters here", hintAt);
  await button(page, "Pause").click();
  await button(page, "Ask Hoot").click();
  await expect(hint(page)).toBeVisible();
  for (const width of [1_440, 820, 390]) {
    await page.setViewportSize({ width, height: 900 });
    await expect.poll(async () => {
      const [x, ask] = await Promise.all([button(page, "Dismiss hint"), button(page, "Ask Hoot")].map(boxOf));
      return { gap: ask.x - x.x - x.width, below: ask.y + ask.height / 2 - x.y - x.height / 2 };
    }).toEqual({ gap: 4, below: 0 });
  }
});

/** Presses the same place twice: the second press comes after the hint did. */
async function pressAskTwice(page: Page, press: (x: number, y: number) => Promise<void>) {
  const pressed = await boxOf(button(page, "Ask Hoot"));
  const [x, y] = await centerOf(button(page, "Ask Hoot"));
  await press(x, y);
  await expect(hint(page)).toBeVisible();
  const covered = await button(page, "Dismiss hint").evaluate((close, { x, y, width, height }) =>
    [x + 1, x + width - 1].flatMap((left) => [y + 1, y + height - 1].map((top) => document.elementFromPoint(left, top)))
      .some((element) => close.contains(element)), pressed);
  expect(covered).toBe(false);
  await press(x, y);
  await expect(hint(page)).toBeVisible();
}

test("a second click where Ask Hoot was in the composer keeps the hint", async ({ page }) => {
  await followBoard(page, hintAt);
  await drawWithMouse(page, [300, 400], [500, 400]);
  await closeWith(page, "Done");
  await pressAskTwice(page, (x, y) => page.mouse.click(x, y));
});

test.describe("touch", () => {
  test.use(TABLET);

  for (const viewport of [{ width: 1024, height: 1366 }, { width: 820, height: 1180 }, { width: 390, height: 844 }]) {
    test(`at ${viewport.width}, a second tap keeps the hint, its X is 48 px and Ask Hoot does not look disabled`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await followBoard(page, hintAt);
      const color = await page.locator("body").evaluate((body) => getComputedStyle(body).color);
      const check = async () => {
        await pressAskTwice(page, (x, y) => page.touchscreen.tap(x, y));
        const target = await button(page, "Dismiss hint").evaluate((close) => {
          const { width, height } = getComputedStyle(close, "::after");
          return { width, height };
        });
        expect(target).toEqual({ width: "48px", height: "48px" });
      };
      await drawWithMouse(page, [100, 500], [300, 500]);
      // Leaves the button hovered, as a tap does on a device; Playwright's tap does not.
      await button(page, "Ask Hoot").click();
      await expect(hint(page)).toBeVisible();
      await expect(button(page, "Ask Hoot")).toHaveAttribute("aria-disabled", "false");
      await expect(button(page, "Ask Hoot").locator(".link")).toHaveCSS("color", color);
      await button(page, "Dismiss hint").tap();
      await check();
      await button(page, "Dismiss hint").tap();
      await closeWith(page, "Done");
      await check();
    });
  }
});

test.describe("on a phone", () => {
  test.use({ ...TABLET, viewport: { width: 390, height: 844 } });

  test("an ordinary hint is read whole, and is not a button", async ({ page }) => {
    await followBoard(page, hintAt);
    await drawWithMouse(page, [100, 500], [300, 500]);
    await button(page, "Ask Hoot").click();
    await expect(hint(page)).toBeVisible();
    await expect(words(page)).toHaveCount(0);
    expect(await hint(page).evaluate(({ scrollHeight, clientHeight }) => scrollHeight - clientHeight)).toBe(0);
    await closeWith(page, "Done");
    await expect(composer(page).getByText(HINT).last()).toBeVisible();
    await expect(words(page)).toHaveCount(0);
  });

  test("turning Hoot off after the microphone leaves focus on the sketch button", async ({ page }) => {
    await openHome(page, ["water enters here"]);
    await listen(page);
    await follow(page);
    await button(page, "Stop recording").tap();
    await chip(page).tap();
    await expect(chip(page)).toHaveCount(0);
    await expect(sketchButton(page)).toBeFocused();
  });

  test("Ask Hoot stays where it was pressed when the hint comes, so a second tap does not dismiss it", async ({ page }) => {
    await followBoard(page, hintAt);
    for (const viewport of [{ width: 390, height: 844 }, { width: 820, height: 1180 }]) {
      await page.setViewportSize(viewport);
      await drawWithMouse(page, [100, 500], [300, 500]);
      const pressed = await boxOf(button(page, "Ask Hoot"));
      await button(page, "Ask Hoot").click();
      await expect(hint(page)).toBeVisible();
      expect(await boxOf(button(page, "Ask Hoot"))).toEqual(pressed);
      await button(page, "Dismiss hint").click();
    }
  });

  test("the chip shares Hoot's row and keeps focus when following starts and stops", async ({ page }) => {
    await answerLive(page);
    await signIn(page);
    await openSketch(page);
    const before = await boxOf(chip(page));
    await chip(page).press("Enter");
    await button(page, "Follow along").press("Enter");
    await expect(hootCard(page).getByRole("button", { name: "Hoot: Following" })).toBeFocused();
    const [{ x, y }, [, askY], paper] = [await boxOf(chip(page)), await centerOf(button(page, "Ask Hoot")), await boxOf(canvas(page))];
    expect({ x, y }).toEqual({ x: before.x, y: before.y });
    expect(askY).toBe((await centerOf(chip(page)))[1]);
    expect(paper.y).toBeLessThan(233);
    await page.keyboard.press("Enter");
    await expect(chip(page)).toHaveText("Hoot: Not following");
    await expect(chip(page)).toBeFocused();
  });
});

for (const reducedMotion of ["no-preference", "reduce"] as const) {
  test(`a hint fades in and rises, motion: ${reducedMotion}`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion });
    await followBoard(page, hintAt);
    await drawWithMouse(page, [300, 400], [500, 400]);
    const watched = hootCard(page).evaluate((card, text) => new Promise<{ faded: boolean; rose: boolean }>((resolve) => {
      let [faded, rose] = [false, false];
      const watch = () => {
        const entering = [...card.querySelectorAll("p:not([role])")].find(({ textContent }) => textContent === text)?.parentElement;
        const { opacity, transform } = entering ? getComputedStyle(entering) : { opacity: "0", transform: "none" };
        faded ||= Number(opacity) > 0 && Number(opacity) < 1;
        rose ||= opacity !== "0" && transform !== "none";
        if (opacity === "1" && transform === "none") resolve({ faded, rose });
        else requestAnimationFrame(watch);
      };
      watch();
    }), HINT);
    await button(page, "Ask Hoot").click();
    expect(await watched).toEqual({ faded: true, rose: reducedMotion === "no-preference" });
  });
}
