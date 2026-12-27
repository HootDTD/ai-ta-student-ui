import { expect, type Locator, type Page } from "@playwright/test";
import type { Shape } from "@/lib/inputs/contract";
import { button, expectShapes, sketchButton } from "./composer";
import { type Point, between, draw, openTouch } from "./pointer";
import { signIn } from "./signIn";

export const TABLET = { hasTouch: true, isMobile: true, viewport: { width: 820, height: 1180 } };

/** Where the middle of a drawing is on a 1440x900 board that has just opened or was fitted: between the top bar and Talk. */
export const FITTED: Point = [720, 412];

export const canvas = (page: Page) => page.getByRole("application", { name: "Drawing area" });
export const board = (page: Page) => page.getByRole("dialog", { name: "Whiteboard" });
export const panel = (page: Page) => board(page).locator("> div").last();
export const strip = (page: Page) => page.getByRole("toolbar", { name: "Drawing tools" });
export const group = (page: Page, name: string) => page.getByRole("group", { name, exact: true });
export const bar = (page: Page) => group(page, "Selection");
export const barButton = (page: Page, name: string) => bar(page).getByRole("button", { name, exact: true });
export const editor = (page: Page) => page.getByRole("textbox", { name: "Text on the board" });

export async function boxOf(locator: Locator) {
  const box = await locator.boundingBox();
  if (box === null) throw new Error("The element is not rendered");
  return box;
}

export async function centerOf(locator: Locator): Promise<Point> {
  const { x, y, width, height } = await boxOf(locator);
  return [x + width / 2, y + height / 2];
}

export async function boardReady(page: Page) {
  await expect(canvas(page)).toBeFocused();
  await expect(panel(page)).toHaveCSS("transform", "none");
}

export async function openSketch(page: Page) {
  await sketchButton(page).click();
  await boardReady(page);
}

export async function openBoard(page: Page) {
  await signIn(page);
  await openSketch(page);
}

/** Another tab of the same browser: it shares the remembered settings and has a draft of its own. */
export async function openBoardInNewTab(page: Page): Promise<Page> {
  const tab = await page.context().newPage();
  await openBoard(tab);
  return tab;
}

export async function closeWith(page: Page, name: "Done" | "Update" | "Cancel") {
  await button(page, name).click();
  await expect(board(page)).toBeHidden();
}

export const inkOf = (shape: Shape | undefined) => {
  if (shape?.kind !== "ink") throw new Error("The board has no ink there");
  return shape;
};

export const widthOf = (shape: Shape | undefined) => {
  const xs = inkOf(shape).points.map(([x]) => x);
  return Math.max(...xs) - Math.min(...xs);
};

export const kindsOf = (shapes: Shape[]) => shapes.map(({ kind }) => kind);

export const rectOf = (shape: Shape | undefined) => {
  if (shape === undefined || !("w" in shape)) throw new Error("The board has no box there");
  return { x: shape.x, y: shape.y, w: shape.w, h: shape.h };
};

export const onlyBox = async (page: Page) => rectOf((await expectShapes(page, 1)).at(0));

export const mouseHand = (page: Page) => ({
  down: async ([x, y]: Point) => {
    await page.mouse.move(x, y);
    await page.mouse.down();
  },
  move: ([x, y]: Point) => page.mouse.move(x, y),
  up: () => page.mouse.up(),
});

export const drawWithMouse = (page: Page, from: Point, to: Point) => draw(mouseHand(page), between(from, to, 5));

export const drawWithFinger = async (page: Page, from: Point, to: Point) =>
  draw(await openTouch(page), between(from, to, 5));

export async function drawRect(page: Page, from: Point = [500, 300], to: Point = [700, 400]) {
  await page.keyboard.press("r");
  await drawWithMouse(page, from, to);
  await expect(bar(page)).toBeVisible();
}

export async function writeText(page: Page, at: Point, text: string) {
  await page.keyboard.press("t");
  await page.mouse.click(...at);
  await expect(editor(page)).toBeFocused();
  await page.keyboard.type(text);
}

/** How far the drawing stands out from the paper around a point, from 0 to 255, in either theme. */
export async function inkAt(page: Page, [x, y]: Point): Promise<number> {
  return canvas(page).evaluate((live, at) => {
    const colour = getComputedStyle(live.parentElement ?? live).backgroundColor;
    const paper = (colour.match(/\d+/g) ?? []).map(Number);
    const levels = [live.previousElementSibling, live].flatMap((layer) => {
      if (!(layer instanceof HTMLCanvasElement)) throw new Error("The board has no canvas there");
      const { left, top, width } = layer.getBoundingClientRect();
      const scale = layer.width / width;
      const { data } = layer.getContext("2d")!.getImageData((at.x - left) * scale - 2, (at.y - top) * scale - 2, 4, 4);
      return Array.from(data, (level, index) => {
        const alpha = data[index - (index % 4) + 3] / 255;
        return index % 4 === 3 ? 0 : Math.abs(level - paper[index % 4]) * alpha;
      });
    });
    return Math.max(...levels);
  }, { x, y });
}

/** Where the finished drawing ends on the right, in pixels from the left of the paper; at the paper's edge when it is cut off. */
export const inkRight = (page: Page): Promise<number> =>
  canvas(page).evaluate((live) => {
    const scene = live.previousElementSibling;
    if (!(scene instanceof HTMLCanvasElement)) throw new Error("The board has no canvas there");
    const { width, height } = scene;
    const pixels = new Uint32Array(scene.getContext("2d")!.getImageData(0, 0, width, height).data.buffer);
    let right = 0;
    pixels.forEach((pixel, index) => {
      if (pixel !== pixels[0]) right = Math.max(right, index % width);
    });
    return right / (width / scene.clientWidth);
  });

export const expectInkAt = (page: Page, at: Point) => expect.poll(() => inkAt(page, at)).toBeGreaterThan(100);
export const expectPaperAt = (page: Page, at: Point) => expect.poll(() => inkAt(page, at)).toBeLessThan(15);
