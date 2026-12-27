import { expect, test } from "@playwright/test";
import { resetMock, setMock } from "./support/mock";
import { signIn } from "./support/signIn";

test.beforeEach(resetMock);

test("a typed question is sent as before and its answer streams in", async ({ page }) => {
  await setMock("speed=0.5");
  await signIn(page);
  await page.getByRole("textbox", { name: /^Ask anything/ }).fill("What is an improper integral? /short");
  const request = page.waitForRequest("**/api/ask/stream");
  await page.getByRole("button", { name: "Send" }).click();

  expect((await request).postDataJSON()).toEqual({
    chat_id: expect.stringMatching(/^chat-/),
    search_space_id: 101,
    question: "What is an improper integral? /short",
    attachments: [],
  });
  const answer = page.locator(".turn[data-speaker=hoot] .row__body");
  await expect(answer.and(page.locator("[aria-busy=true]"))).toContainText("An improper integral is");
  await expect(answer).not.toHaveAttribute("aria-busy");
  await expect(answer).toContainText("It is defined as a limit of ordinary integrals");
  await expect(answer.locator(".katex")).not.toHaveCount(0);
});
