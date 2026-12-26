import { expect, type Page } from "@playwright/test";

export const LAYOUTS = [
  { size: "1440x900", use: { viewport: { width: 1440, height: 900 } } },
  { size: "820x1180", use: { viewport: { width: 820, height: 1180 }, hasTouch: true, isMobile: true } },
  { size: "390x844", use: { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true } },
];

export const THEMES = ["light", "dark"] as const;

/** Takes the picture once the page stands still. */
export async function settled(page: Page, path: string) {
  await expect(async () => {
    const before = await page.screenshot({ animations: "disabled", caret: "hide" });
    await page.waitForTimeout(200);
    expect((await page.screenshot({ path, animations: "disabled", caret: "hide" })).equals(before)).toBe(true);
  }).toPass({ intervals: [0], timeout: 10_000 });
}
