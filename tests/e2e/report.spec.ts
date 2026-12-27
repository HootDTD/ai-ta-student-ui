import { expect, test, type Page } from "@playwright/test";
import { button } from "./support/composer";
import { resetMock } from "./support/mock";
import { reading, sendSketch } from "./support/work";

test.beforeEach(resetMock);

const LABEL = "Sketch (no typed text)";

async function openReport(page: Page) {
  await page.getByRole("button", { name: /menu/i }).click();
  const opened = page.waitForEvent("popup");
  await page.getByRole("menuitem", { name: /report/i }).click();
  return opened;
}

test("the report names a turn that was only a sketch, live and after a reload", async ({ page }) => {
  await page.addInitScript(() => { window.print = () => {}; });
  await sendSketch(page);
  await expect((await openReport(page)).getByText(LABEL)).toHaveCount(2);

  await page.reload();
  await button(page, "Sketch").click();
  await expect(reading(page)).toBeVisible();
  const report = await openReport(page);
  await expect(report.getByText(LABEL)).toHaveCount(2);
  await expect(report.getByText("[sketched question]")).toHaveCount(0);
});
