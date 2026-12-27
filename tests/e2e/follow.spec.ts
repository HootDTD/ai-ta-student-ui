import { expect, test } from "@playwright/test";
import { button } from "./support/composer";
import { resetMock, setMock } from "./support/mock";
import { signIn } from "./support/signIn";
import { closeWith, openSketch } from "./support/whiteboard";
import { hootTurn, pressSend } from "./support/work";
import { drawBox } from "./surfaces/onHome";

test.beforeEach(resetMock);

for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }, { width: 844, height: 390 }]) {
  test(`the page follows the answer to a first sketch while it is written, ${viewport.width} px`, async ({ page }) => {
    test.setTimeout(60_000);
    await page.setViewportSize(viewport);
    await setMock("speed=1");
    await signIn(page);
    await openSketch(page);
    await drawBox(page);
    await closeWith(page, "Done");
    const watch = await page.evaluateHandle(() => {
      const seen = { jumps: 0, furthest: 0, strayed: 0 };
      const scroller = document.querySelector(".scroller")!;
      const look = () => {
        if (document.querySelector(".jump-latest")) seen.jumps += 1;
        if (document.querySelector(".turn[data-speaker=hoot] .prose")) {
          seen.furthest = Math.max(seen.furthest, scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight);
          const leaving = document.querySelector(".hoot-wait");
          if (leaving) seen.strayed = Math.max(seen.strayed, leaving.getBoundingClientRect().top - leaving.closest(".turn")!.getBoundingClientRect().bottom);
        }
        requestAnimationFrame(look);
      };
      look();
      return seen;
    });
    await pressSend(page);
    await expect(hootTurn(page)).toHaveAttribute("aria-busy", "true");
    await expect(hootTurn(page)).not.toHaveAttribute("aria-busy", { timeout: 30_000 });
    await expect(button(page, "Jump to latest ↓")).toHaveCount(0);
    const { jumps, furthest, strayed } = await watch.jsonValue();
    expect(jumps).toBe(0);
    expect(strayed).toBe(0);
    expect(furthest).toBeLessThanOrEqual(80);
    expect(await page.locator(".scroller").evaluate(({ scrollHeight, clientHeight }) => scrollHeight - clientHeight)).toBeGreaterThan(80);
  });
}
