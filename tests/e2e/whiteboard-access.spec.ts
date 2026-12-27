import { expect, test, type Locator } from "@playwright/test";
import { axeViolations } from "./support/axe";
import { button, seedDraft, sketchButton } from "./support/composer";
import { resetMock } from "./support/mock";
import { FORTY_SHAPES } from "./support/shapes";
import { signIn } from "./support/signIn";
import { board, boxOf, canvas, group, openBoard } from "./support/whiteboard";

test.beforeEach(resetMock);

test.describe("sizes (W-30)", () => {
  const VIEWPORTS = [[1440, 900], [1024, 1366], [820, 1180], [390, 844], [844, 390], [507, 1180]] as const;
  for (const { pointer, touch, size } of [{ pointer: "fine", touch: false, size: 44 }, { pointer: "coarse", touch: true, size: 48 }]) {
    for (const [width, height] of VIEWPORTS) {
      test.describe(`${pointer} at ${width}x${height}`, () => {
        test.use({ hasTouch: touch, isMobile: touch, viewport: { width, height } });

        test(`targets are at least ${size} px, on screen and apart`, async ({ page }) => {
          const measure = async (scope: Locator) => {
            const boxes = await Promise.all((await scope.getByRole("button").or(scope.getByRole("switch")).all()).map(boxOf));
            boxes.forEach((box, index) => {
              expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(size);
              expect(box.x).toBeGreaterThanOrEqual(0);
              expect(box.y).toBeGreaterThanOrEqual(0);
              expect(box.x + box.width).toBeLessThanOrEqual(width);
              expect(box.y + box.height).toBeLessThanOrEqual(height);
              const covered = boxes.slice(index + 1).filter((other) =>
                box.x + box.width > other.x + 0.01 && other.x + other.width > box.x + 0.01 &&
                box.y + box.height > other.y + 0.01 && other.y + other.height > box.y + 0.01);
              expect(covered).toEqual([]);
            });
            return boxes.length;
          };
          await openBoard(page);
          expect(await measure(board(page))).toBe((width < 560 ? 13 : 15) + (touch ? 0 : 1));
          for (const [name, count] of [["Colour", 10], ["More", 5]] as const) {
            await button(page, name).click();
            const popover = group(page, name).first();
            await expect(popover).toHaveCSS("transform", "none");
            expect(await measure(popover)).toBe(count);
            await button(page, name).click();
            await expect(popover).toBeHidden();
          }
        });
      });
    }
  }

  test("the top bar is lower below 480 px of height", async ({ page }) => {
    await page.setViewportSize({ width: 844, height: 390 });
    await openBoard(page);
    expect((await boxOf(canvas(page))).y).toBe(48);
  });
});

test.describe("accessibility", () => {
  test("focus stays on the board, shows a ring everywhere and returns to the opener (A-2, A-3)", async ({ page }) => {
    await signIn(page);
    await sketchButton(page).press("Enter");
    await expect(canvas(page)).toBeFocused();
    const seen = new Set<string>();
    for (let press = 0; press < 10; press += 1) {
      await page.keyboard.press("Tab");
      await expect(page.locator(":focus:not(dialog *)")).toHaveCount(0);
      const focused = await page.evaluate(() => {
        const control = document.querySelector("dialog button:focus");
        if (control === null) return null;
        const outlines = [control, ...control.children].map((element) => {
          const style = getComputedStyle(element);
          return `${style.outlineWidth} ${style.outlineStyle} ${style.outlineColor}`;
        });
        return { name: control.getAttribute("aria-label") ?? control.textContent!.toLowerCase(), outlines };
      });
      if (focused === null) continue;
      seen.add(focused.name);
      const rings = focused.outlines.filter((outline) => outline === "2px solid rgb(26, 22, 18)");
      expect(rings, `${focused.name} has ${focused.outlines.join(" | ")}`).toHaveLength(1);
    }
    expect([...seen].sort()).toEqual(["100%, zoom to fit", "More", "Pen", "Talk", "cancel", "done", "hoot: not following"]);
    await button(page, "Cancel").press("Enter");
    await expect(sketchButton(page)).toBeFocused();
  });

  test.describe("with reduced motion", () => {
    test.use({ contextOptions: { reducedMotion: "reduce" } });
    test("nothing on the board moves on the way to its place (A-5)", async ({ page }) => {
      await signIn(page);
      await page.evaluate(() => {
        const transforms = new Set<string>();
        Object.assign(window, { transforms });
        new MutationObserver((records) => {
          for (const { target } of records) {
            if (target instanceof HTMLElement) transforms.add(target.style.transform);
          }
        }).observe(document.body, { attributes: true, attributeFilter: ["style"], subtree: true });
      });
      await sketchButton(page).click();
      await button(page, "Colour").click();
      await button(page, "Blue").click();
      await page.keyboard.press("Escape");
      await button(page, "More").click();
      await expect(group(page, "More")).toHaveCSS("opacity", "1");
      const isLooping = () => document.getAnimations().some((animation) => animation.effect?.getTiming().iterations === Infinity);
      expect(await page.evaluate(isLooping)).toBe(false);
      const transforms = await page.evaluate(() => ("transforms" in window && window.transforms instanceof Set ? [...window.transforms] : null));
      expect(transforms?.sort()).toEqual(["", "none", "translateY(-4px)"]);
    });
  });

  for (const theme of ["light", "dark"] as const) {
    test.describe(`in the ${theme} theme`, () => {
      test.use({ colorScheme: theme });
      for (const [name, events, opens] of [
        ["empty", [], []],
        ["with shapes", FORTY_SHAPES, []],
        ["tool variants", FORTY_SHAPES, ["Arrow", "Arrow"]],
        ["colour", FORTY_SHAPES, ["Colour"]],
        ["more", FORTY_SHAPES, ["More"]],
        ["shortcuts", FORTY_SHAPES, ["More", "Keyboard shortcuts"]],
      ] as const) {
        test(`axe finds no violation: ${name}`, async ({ page }) => {
          await seedDraft(page, [...events]);
          await openBoard(page);
          for (const opener of opens) await button(page, opener).click();
          await expect(page.locator("[popover][inert]")).toHaveCount(0);
          for (const panel of await page.locator("[popover], dialog > div").all()) await expect(panel).toHaveCSS("opacity", "1");
          expect(await axeViolations(page)).toEqual([]);
        });
      }
    });
  }
});
