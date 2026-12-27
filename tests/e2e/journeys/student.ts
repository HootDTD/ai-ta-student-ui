import { expect, test, type Locator, type Page } from "@playwright/test";
import { button, question } from "../support/composer";
import { type Point, between, draw, openPen, openTouch } from "../support/pointer";
import { mic } from "../support/voice";
import { board, boardReady, boxOf, canvas, mouseHand } from "../support/whiteboard";
import { answered, hootTurn, requestOf } from "../support/work";

const HANDS = { mouse: mouseHand, pen: openPen, finger: openTouch };

const DEVICES = [
  { width: 1440, height: 900, hand: "mouse" },
  { width: 1024, height: 1366, hand: "pen" },
  { width: 820, height: 1180, hand: "pen" },
  { width: 390, height: 844, hand: "finger" },
  { width: 844, height: 390, hand: "finger" },
  { width: 507, height: 1180, hand: "pen" },
] as const;

export type Student = ReturnType<typeof studentWith>;

/** The same journey at a desk, on a tablet, on a phone, and beside another app. */
export function onEachDevice(describe: (studentOn: (page: Page) => Student) => void) {
  for (const { width, height, hand } of DEVICES) {
    test.describe(`${width}x${height} with a ${hand}`, () => {
      const isTouch = hand !== "mouse";
      test.use({ viewport: { width, height }, hasTouch: isTouch, isMobile: isTouch });
      describe((page) => studentWith(page, hand));
    });
  }
}

function studentWith(page: Page, hand: keyof typeof HANDS) {
  const press = (control: Locator) => (hand === "mouse" ? control.click() : control.tap());

  const stroke = async (down = 0.5) => {
    const { x, y, width, height } = await boxOf(canvas(page));
    const at = (across: number): Point => [x + width * across, y + height * down];
    await draw(await HANDS[hand](page), between(at(0.35), at(0.65), 5));
  };

  const openBoard = async () => {
    await press(button(page, "Sketch: open whiteboard"));
    await boardReady(page);
  };

  const done = async () => {
    await press(button(page, "Done"));
    await expect(board(page)).toBeHidden();
  };

  const talk = async (control = mic(page)) => {
    await press(control);
    await press(button(page, "Use voice"));
    await expect(control).toHaveAccessibleName("Stop recording");
  };

  return {
    press,
    stroke,
    openBoard,
    done,
    talk,
    sketch: async () => {
      await openBoard();
      await stroke();
      await done();
    },
    speak: async (words: string) => {
      await talk();
      await expect(question(page)).toHaveValue(words, { timeout: 10_000 });
      await press(mic(page));
      await expect(mic(page)).toHaveAccessibleName("Talk");
    },
    send: () => requestOf(page, () => press(button(page, "Send"))),
  };
}

export async function expectAnswered(page: Page, turns = 1) {
  await expect(hootTurn(page)).toHaveCount(turns);
  await answered(page);
  await expect(question(page)).toHaveValue("");
  await expect(page.getByRole("alert").filter({ hasText: /\S/ })).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
}
