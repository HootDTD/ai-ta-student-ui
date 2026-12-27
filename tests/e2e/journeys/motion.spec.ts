import { expect, test, type Page } from "@playwright/test";
import { button } from "../support/composer";
import { resetMock, setMock } from "../support/mock";
import { boardMic, fakeMicrophone, mic, openHome } from "../support/voice";
import { reading, SUMMARY } from "../support/work";
import { expectAnswered, onEachDevice } from "./student";

test.use({ launchOptions: fakeMicrophone("tone-bursts.wav"), contextOptions: { reducedMotion: "reduce" } });
test.beforeEach(resetMock);

declare global {
  interface Window {
    moved: Set<string>;
  }
}

const ANIMATED_FRAMES = 4;

/** Notes what loops, and what changes its place for several frames in a row. A jump to the new place is one frame. */
const watchMotion = (page: Page) => page.addInitScript((animatedFrames) => {
  window.moved = new Set();
  let runs = new Map<Element, { transform: string; changes: number }>();
  const note = (reason: string, element: Element | null) => window.moved.add(`${reason}: ${element?.outerHTML.slice(0, 120)}`);
  const watch = () => {
    const animated = document.getAnimations().flatMap(({ effect }) => (effect instanceof KeyframeEffect ? [effect] : []));
    for (const effect of animated) if (effect.getTiming().iterations === Infinity) note("loops", effect.target);
    const placed = [...document.querySelectorAll("[style*=transform]"), ...animated.flatMap(({ target }) => target ?? [])];
    const next: typeof runs = new Map();
    for (const element of placed) {
      const { transform } = getComputedStyle(element);
      const last = runs.get(element);
      const changes = last !== undefined && last.transform !== transform ? last.changes + 1 : 0;
      next.set(element, { transform, changes });
      if (changes >= animatedFrames) note("moves", element);
    }
    runs = next;
    requestAnimationFrame(watch);
  };
  requestAnimationFrame(watch);
}, ANIMATED_FRAMES);

onEachDevice((studentOn) => {
  test("A-5: with reduced motion nothing moves or loops in a whole turn", async ({ page }) => {
    await watchMotion(page);
    await openHome(page, ["water enters here"]);
    await page.evaluate(() => window.moved.clear());
    const student = studentOn(page);
    await student.openBoard();
    await student.talk(boardMic(page));
    await student.stroke();
    await student.press(button(page, "More"));
    await expect(button(page, "Clear board")).toBeVisible();
    await page.keyboard.press("Escape");
    await student.done();
    await student.press(mic(page));
    await expect(mic(page)).toHaveAccessibleName("Talk");
    await setMock("speed=0.3");
    await student.send();
    await expect(reading(page).getByText(SUMMARY)).toBeVisible();
    await expectAnswered(page);
    expect(await page.evaluate(() => [...window.moved])).toEqual([]);
  });
});
