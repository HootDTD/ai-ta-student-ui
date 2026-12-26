import type { Page } from "@playwright/test";

/** Opens the chat home, through the sign-in form when this browser has no session yet, and waits until a question can be typed. */
export async function signIn(page: Page): Promise<void> {
  await page.goto("/");
  const email = page.getByLabel("Email");
  const question = page.getByRole("textbox", { name: /^Ask anything about Calculus II/ });
  await email.or(question).waitFor();
  if (await email.isVisible()) {
    await email.fill("maya@hoot.test");
    await page.getByLabel("Password").fill("anything");
    await page.getByRole("button", { name: "Sign in" }).click();
  }
  await question.waitFor();
}
