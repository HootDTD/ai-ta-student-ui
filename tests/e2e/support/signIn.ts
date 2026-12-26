import type { Page } from "@playwright/test";

/** Signs in through the form and waits until a question can be typed. */
export async function signIn(page: Page): Promise<void> {
  await page.goto("/");
  await page.getByLabel("Email").fill("maya@hoot.test");
  await page.getByLabel("Password").fill("anything");
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.getByRole("textbox", { name: /^Ask anything about Calculus II/ }).waitFor();
}
