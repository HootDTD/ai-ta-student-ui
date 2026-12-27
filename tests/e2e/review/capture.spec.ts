import { expect, test, type Page } from "@playwright/test";
import { resetMock } from "../support/mock";
import { fakeMicrophone } from "../support/voice";
import { TABLET } from "../support/whiteboard";
import { motionOf, SURFACES, THEMES } from "../surfaces";

const LAYOUTS = [
  { size: "1440x900", use: { viewport: { width: 1440, height: 900 } } },
  { size: "820x1180", use: TABLET },
  { size: "390x844", use: { ...TABLET, viewport: { width: 390, height: 844 } } },
];

const shoot = (page: Page, path?: string) => page.screenshot({ path, animations: "disabled", caret: "hide" });

/** Takes the picture once the page stands still. */
async function shootSettled(page: Page, path: string) {
  await expect(async () => {
    const before = await shoot(page);
    await page.waitForTimeout(200);
    expect((await shoot(page, path)).equals(before)).toBe(true);
  }).toPass({ intervals: [0], timeout: 10_000 });
}

test.use({ launchOptions: fakeMicrophone("tone-bursts.wav") });
test.beforeEach(resetMock);

for (const { size, use } of LAYOUTS) {
  for (const theme of THEMES) {
    for (const [group, surfaces] of Object.entries(SURFACES)) {
      test.describe(`${size} ${theme}`, () => {
        test.use({ ...use, colorScheme: theme, contextOptions: { reducedMotion: motionOf(group) } });
        for (const { name, moves, show } of surfaces) {
          test(`${group} ${name}`, async ({ page }) => {
            await show(page);
            const path = `test-results/review/${group}/${name}-${size}-${theme}.png`;
            await (moves ? shoot(page, path) : shootSettled(page, path));
          });
        }
      });
    }
  }
}
