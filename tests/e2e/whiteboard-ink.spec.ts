import { expect, test } from "@playwright/test";
import { button, expectShapes, readLog, sketchButton } from "./support/composer";
import { resetMock } from "./support/mock";
import { between, draw, openEraserEnd, openPen, openTouch } from "./support/pointer";
import { signIn } from "./support/signIn";
import {
  canvas, drawWithFinger, drawWithMouse, expectInkAt, expectPaperAt, inkAt, inkOf, mouseHand, openBoard, openBoardInNewTab, panel, TABLET, widthOf,
} from "./support/whiteboard";

test.beforeEach(resetMock);

test.describe("opening (W-1, W-2)", () => {
  test("is inset 24 px on a wide screen, full below 1024 px, with a lower top bar below 480 px of height", async ({ page }) => {
    await openBoard(page);
    await expect.poll(() => panel(page).boundingBox()).toEqual({ x: 24, y: 24, width: 1392, height: 852 });
    await page.setViewportSize({ width: 1023, height: 700 });
    await expect.poll(() => panel(page).boundingBox()).toEqual({ x: 0, y: 0, width: 1023, height: 700 });
    const paperTop = async () => (await canvas(page).boundingBox())?.y;
    await expect.poll(paperTop).toBe(56);
    await page.setViewportSize({ width: 1023, height: 479 });
    await expect.poll(paperTop).toBe(48);
  });

  test.describe("on a tablet", () => {
    test.use({ hasTouch: true, isMobile: true, viewport: { width: 1366, height: 1024 } });
    test("fills a wide screen", async ({ page }) => {
      await openBoard(page);
      await expect.poll(() => panel(page).boundingBox()).toEqual({ x: 0, y: 0, width: 1366, height: 1024 });
    });
  });

  test("the first contact after opening draws", async ({ page }) => {
    await signIn(page);
    await sketchButton(page).click();
    await expect(canvas(page)).toBeFocused();
    await drawWithMouse(page, [500, 400], [700, 400]);
    const [shape] = await expectShapes(page, 1);
    expect(inkOf(shape).points).toHaveLength(6);
  });
});

test.describe("a stroke", () => {
  test("shows while it is drawn and stays after release", async ({ page }) => {
    await openBoard(page);
    const hand = mouseHand(page);
    await hand.down([500, 400]);
    for (const point of between([500, 400], [700, 400], 8)) await hand.move(point);
    await expectInkAt(page, [600, 400]);
    expect(await readLog(page)).toEqual([]);
    await hand.up();
    await expectShapes(page, 1);
    await expectInkAt(page, [600, 400]);
  });

  test("keeps every pen sample with an increasing time", async ({ page }) => {
    await openBoard(page);
    const path = between([400, 300], [800, 500], 40);
    await draw(await openPen(page), path);
    const { input, points, t0, t1 } = inkOf((await expectShapes(page, 1)).at(0));
    expect(input).toBe("pen");
    expect(points.length).toBeGreaterThanOrEqual(path.length);
    expect(points[0]?.[2]).toBeCloseTo(0.6);
    const times = points.map(([, , , t]) => t);
    expect(times).toEqual([...times].sort((a, b) => a - b));
    expect(new Set(times).size).toBeGreaterThan(path.length / 2);
    expect([t0, t1 >= Math.max(...times)]).toEqual([times[0], true]);
  });
});

test.describe("pen buttons (W-12)", () => {
  test("a barrel button never draws", async ({ page }) => {
    await openBoard(page);
    await draw(await openPen(page, "barrel"), between([400, 300], [600, 300], 5));
    await drawWithMouse(page, [400, 500], [600, 500]);
    const [shape] = await expectShapes(page, 1);
    expect(inkOf(shape).input).toBe("mouse");
    await expectPaperAt(page, [500, 300]);
  });

  test("the eraser end dims what it touches, removes it on release and gives the pen back", async ({ page }) => {
    await openBoard(page);
    await drawWithMouse(page, [400, 300], [800, 300]);
    await drawWithMouse(page, [400, 600], [800, 600]);
    await expectShapes(page, 2);

    const eraserEnd = openEraserEnd(canvas(page));
    await eraserEnd.down([500, 200]);
    await eraserEnd.move([500, 400]);
    await expect.poll(() => inkAt(page, [600, 300])).toBeLessThan(110);
    expect(await inkAt(page, [600, 300])).toBeGreaterThan(30);
    await expectInkAt(page, [600, 600]);
    await eraserEnd.up([500, 400]);
    await expectShapes(page, 1);
    await expectPaperAt(page, [600, 300]);

    await drawWithMouse(page, [400, 450], [800, 450]);
    await expectShapes(page, 2);
  });
});

test.describe("pan and zoom (W-19)", () => {
  test("ctrl and the wheel zoom about the pointer, within 25% to 400%", async ({ page }) => {
    await openBoard(page);
    await drawWithMouse(page, [600, 400], [700, 400]);
    await page.mouse.move(600, 400);
    await page.keyboard.down("Control");
    for (let notch = 0; notch < 30; notch += 1) await page.mouse.wheel(0, -100);
    await page.keyboard.up("Control");
    await expectInkAt(page, [900, 400]);
    await drawWithMouse(page, [600, 600], [1000, 600]);
    const shapes = await expectShapes(page, 2);
    expect(shapes.map((shape) => Math.round(widthOf(shape)))).toEqual([100, 100]);
  });

  test("the wheel pans", async ({ page }) => {
    await openBoard(page);
    await drawWithMouse(page, [600, 400], [700, 400]);
    await expectInkAt(page, [650, 400]);
    await page.mouse.wheel(50, 100);
    await expectInkAt(page, [600, 300]);
    await expectPaperAt(page, [650, 400]);
  });

  for (const modifier of ["Control", "Meta"]) {
    test(`${modifier} with plus and minus zooms`, async ({ page }) => {
      await openBoard(page);
      await page.keyboard.press(`${modifier}+=`);
      await page.keyboard.press(`${modifier}++`);
      await drawWithMouse(page, [600, 400], [800, 400]);
      for (let press = 0; press < 3; press += 1) await page.keyboard.press(`${modifier}+-`);
      await drawWithMouse(page, [600, 600], [750, 600]);
      const shapes = await expectShapes(page, 2);
      expect(shapes.map((shape) => Math.round(widthOf(shape)))).toEqual([100, 200]);
    });
  }
});

test.describe("touch", () => {
  test.use(TABLET);

  test("one finger draws, two pan and zoom without leaving a mark (W-20)", async ({ page }) => {
    await openBoard(page);
    await drawWithFinger(page, [300, 400], [500, 400]);
    await expectShapes(page, 1);
    await expectInkAt(page, [400, 400]);

    const fingers = await openTouch(page);
    await fingers.down([350, 400]);
    await fingers.down([350, 400], [450, 400]);
    for (let step = 1; step <= 5; step += 1) await fingers.move([350 - step * 10, 400 + step * 20], [450 + step * 10, 400 + step * 20]);
    await fingers.up();
    await expectInkAt(page, [230, 500]);
    await expectPaperAt(page, [400, 400]);
    await expectShapes(page, 1);

    await drawWithFinger(page, [300, 800], [500, 800]);
    const shapes = await expectShapes(page, 2);
    expect(shapes.map((shape) => Math.round(widthOf(shape)))).toEqual([200, 100]);
  });

  test("the first pen contact removes the palm and stops fingers from drawing (W-21)", async ({ page }) => {
    await openBoard(page);
    const palm = await openTouch(page);
    await palm.down([600, 900]);
    await palm.move([610, 910]);
    await draw(await openPen(page), between([300, 400], [500, 400], 5));
    await palm.up();
    await expectShapes(page, 1);
    await expectPaperAt(page, [605, 905]);

    await drawWithFinger(page, [300, 700], [500, 700]);
    await draw(await openPen(page), between([300, 800], [500, 800], 5));
    const shapes = await expectShapes(page, 2);
    expect(shapes.map((shape) => inkOf(shape).input)).toEqual(["pen", "pen"]);
  });

  test("a touch stroke that ended just before the pen is removed, and the mode is remembered (W-21)", async ({ page }) => {
    await openBoard(page);
    const pen = await openPen(page);
    await drawWithFinger(page, [600, 900], [620, 910]);
    await draw(pen, between([300, 400], [500, 400], 5));
    await expect.poll(async () => (await readLog(page)).map(({ op }) => op)).toEqual(["add", "remove", "add"]);
    await expectShapes(page, 1);

    const tab = await openBoardInNewTab(page);
    await drawWithFinger(tab, [300, 700], [500, 700]);
    await draw(await openPen(tab), between([300, 800], [500, 800], 5));
    const [shape] = await expectShapes(tab, 1);
    expect(inkOf(shape).input).toBe("pen");
  });

  test("rotation keeps the centre, the pen and a stroke in progress (W-29)", async ({ page }) => {
    await openBoard(page);
    const pen = await openPen(page);
    await draw(pen, between([360, 618], [460, 618], 4));
    await expectInkAt(page, [410, 618]);
    await pen.down([300, 300]);
    await pen.move([340, 300]);
    await page.setViewportSize({ width: 1180, height: 820 });
    await expect.poll(async () => (await canvas(page).boundingBox())?.width).toBe(1180);
    await expectInkAt(page, [590, 438]);
    await pen.move([600, 700]);
    await pen.up([600, 700]);
    await expectShapes(page, 2);
    await draw(pen, between([800, 300], [900, 300], 4));
    await expectShapes(page, 3);
    await expectInkAt(page, [590, 438]);
  });
});

test("the page never reacts to a contact on the canvas (W-26)", async ({ page }) => {
  await openBoard(page);
  await expect(canvas(page)).toHaveCSS("touch-action", "none");
  await expect(canvas(page)).toHaveCSS("user-select", "none");
  const prevented = await canvas(page).evaluate((element) =>
    ["touchstart", "touchmove", "touchend", "contextmenu", "gesturestart", "gesturechange"].map((type) => {
      const event = Object.assign(new Event(type, { bubbles: true, cancelable: true }), { targetTouches: [] });
      return !element.dispatchEvent(event);
    }),
  );
  expect(prevented).toEqual(Array.from({ length: 6 }, () => true));
  const isWheelPrevented = await button(page, "Cancel").evaluate(
    (element) => !element.dispatchEvent(new WheelEvent("wheel", { bubbles: true, cancelable: true, ctrlKey: true, deltaY: 1 })),
  );
  expect(isWheelPrevented).toBe(true);
});
