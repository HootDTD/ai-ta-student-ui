import { randomUUID } from "node:crypto";
import type { Page } from "@playwright/test";
import { button, question } from "../support/composer";

export const BACKEND_URL = "http://127.0.0.1:8010";

/** Signs in a student nobody has seen before, so every test starts without chats. */
export async function connect(page: Page) {
  await page.goto("/");
  await page.getByLabel("Email").fill(`${randomUUID()}@hoot.test`);
  await page.getByLabel("Password").fill("anything");
  await button(page, "Sign in").click();
  await question(page).waitFor();
}

/** What the scripted models were sent for this text since the backend started, as JSON. */
export async function modelRequests(page: Page, kind: "structured" | "solver", text: string): Promise<string[]> {
  const sent: Record<typeof kind, object[]> = await (await page.request.get(`${BACKEND_URL}/e2e/model-requests`)).json();
  return sent[kind].map((request) => JSON.stringify(request)).filter((request) => request.includes(text));
}
