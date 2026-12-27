import { expect, test, type Page } from "@playwright/test";
import { axeViolations } from "./support/axe";
import { resetMock } from "./support/mock";
import { fakeMicrophone } from "./support/voice";
import { TABLET } from "./support/whiteboard";
import { motionOf, SURFACES, THEMES } from "./surfaces";

/** Colour follows the theme and layout the width, so each theme takes one end of the widths. */
const LOOKS = {
  light: { viewport: { width: 1440, height: 900 } },
  dark: { ...TABLET, viewport: { width: 390, height: 844 } },
};

/** iPadOS zooms the page into a field with smaller text. */
const smallFields = (page: Page) =>
  page.locator("textarea:visible").evaluateAll((fields) => fields.filter((field) => parseFloat(getComputedStyle(field).fontSize) < 16).length);

test.use({ launchOptions: fakeMicrophone("tone-bursts.wav") });
test.beforeEach(resetMock);

for (const theme of THEMES) {
  for (const [group, surfaces] of Object.entries(SURFACES)) {
    test.describe(`${theme} theme`, () => {
      test.use({ ...LOOKS[theme], colorScheme: theme, contextOptions: { reducedMotion: motionOf(group) } });
      for (const { name, show } of surfaces) {
        test(`axe finds no violation: ${group} ${name}`, async ({ page }) => {
          await show(page);
          await expect.poll(() => axeViolations(page)).toEqual([]);
          expect(await smallFields(page)).toBe(0);
        });
      }
    });
  }
}
