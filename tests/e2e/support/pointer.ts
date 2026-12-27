import type { Locator, Page } from "@playwright/test";

export type Point = readonly [x: number, y: number];

const BUTTONS = { tip: { button: "left", buttons: 1 }, barrel: { button: "right", buttons: 2 } } as const;

export async function openPen(page: Page, contact: keyof typeof BUTTONS = "tip") {
  const session = await page.context().newCDPSession(page);
  const send = (type: "mousePressed" | "mouseMoved" | "mouseReleased", [x, y]: Point) =>
    session.send("Input.dispatchMouseEvent", {
      type,
      x,
      y,
      ...BUTTONS[contact],
      clickCount: type === "mouseMoved" ? 0 : 1,
      force: type === "mouseReleased" ? 0 : 0.6,
      pointerType: "pen",
    });
  return {
    down: (at: Point) => send("mousePressed", at),
    move: (at: Point) => send("mouseMoved", at),
    up: (at: Point) => send("mouseReleased", at),
  };
}

export async function openTouch(page: Page) {
  const session = await page.context().newCDPSession(page);
  const send = (type: "touchStart" | "touchMove" | "touchEnd", points: Point[]) =>
    session.send("Input.dispatchTouchEvent", { type, touchPoints: points.map(([x, y], id) => ({ x, y, id })) });
  return {
    down: (...points: Point[]) => send("touchStart", points),
    move: (...points: Point[]) => send("touchMove", points),
    up: () => send("touchEnd", []),
  };
}

export function openEraserEnd(canvas: Locator) {
  const send = (type: string, buttons: number, [clientX, clientY]: Point) =>
    canvas.dispatchEvent(type, { pointerId: 1, pointerType: "pen", button: 5, buttons, clientX, clientY });
  return {
    down: (at: Point) => send("pointerdown", 32, at),
    move: (at: Point) => send("pointermove", 32, at),
    up: (at: Point) => send("pointerup", 0, at),
  };
}

type Hand = { down: (at: Point) => Promise<unknown>; move: (at: Point) => Promise<unknown>; up: (at: Point) => Promise<unknown> };

export async function draw({ down, move, up }: Hand, [first, ...rest]: [Point, ...Point[]]) {
  await down(first);
  for (const point of rest) await move(point);
  await up(rest.at(-1) ?? first);
}

export const between = ([x0, y0]: Point, [x1, y1]: Point, steps: number): [Point, ...Point[]] => [
  [x0, y0],
  ...Array.from({ length: steps }, (_, index): Point => [
    x0 + ((x1 - x0) * (index + 1)) / steps,
    y0 + ((y1 - y0) * (index + 1)) / steps,
  ]),
];
