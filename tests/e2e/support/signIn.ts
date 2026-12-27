import type { Page } from "@playwright/test";

const question = (page: Page) => page.getByRole("textbox", { name: /^Ask anything about Calculus II/ });

/** Fills the sign-in form that is on the page, without loading the page again. */
export async function signInAs(page: Page, email: string): Promise<void> {
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill("anything");
  await page.getByRole("button", { name: "Sign in" }).click();
  await question(page).waitFor();
}

/** Opens the chat home, through the sign-in form when this browser has no session yet, and waits until a question can be typed. */
export async function signIn(page: Page): Promise<void> {
  await page.goto("/");
  const email = page.getByLabel("Email");
  await email.or(question(page)).waitFor();
  if (await email.isVisible()) await signInAs(page, "maya@hoot.test");
}
