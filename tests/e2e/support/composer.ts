import type { Page } from "@playwright/test";
import { boardEventSchema, type BoardEvent, phraseRangeSchema, segmentSchema, type Shape } from "@/lib/inputs/contract";
import { visibleShapes } from "@/lib/inputs/timeline";
import { expect } from "@playwright/test";
import { z } from "zod";
import { signIn } from "./signIn";

export const PHOTO = "public/owl/fly.png";

export const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
export const question = (page: Page) => page.getByRole("textbox", { name: /^Ask anything/ });
export const send = (page: Page) => button(page, "Send");
export const sketchButton = (page: Page) => button(page, "Sketch: open whiteboard");
export const tile = (page: Page) => button(page, "Edit sketch");
export const photos = (page: Page) => page.locator('input[type="file"]');

const STORAGE_KEY = "hoot_work_draft_v1";
const storedSchema = z.object({
  text: z.string(),
  phrases: z.array(phraseRangeSchema),
  segments: z.array(segmentSchema),
  boardEvents: z.array(boardEventSchema),
});

/** What this tab keeps of the draft. It writes at most once a second, and at once when the tab is hidden, so hide it. */
export async function readDraft(page: Page) {
  const stored = await page.evaluate((key) => {
    Object.defineProperty(document, "visibilityState", { value: "hidden", configurable: true });
    document.dispatchEvent(new Event("visibilitychange"));
    Reflect.deleteProperty(document, "visibilityState");
    return sessionStorage.getItem(key);
  }, STORAGE_KEY);
  return stored === null ? null : storedSchema.parse(JSON.parse(stored));
}

export const readLog = async (page: Page): Promise<BoardEvent[]> => (await readDraft(page))?.boardEvents ?? [];

export async function expectShapes(page: Page, count: number): Promise<Shape[]> {
  const read = async () => visibleShapes(await readLog(page));
  await expect.poll(async () => (await read()).length).toBe(count);
  return read();
}

/** Signs in and leaves a draft in the tab for the next load, as if the student had drawn it before a reload. */
export async function seedDraft(page: Page, boardEvents: BoardEvent[], text = "") {
  await signIn(page);
  await page.addInitScript(({ key, draft }) => {
    if (sessionStorage.getItem("seeded") !== null) return;
    sessionStorage.setItem("seeded", "yes");
    sessionStorage.setItem(key, draft);
  }, { key: STORAGE_KEY, draft: JSON.stringify({ text, phrases: [], segments: [], boardEvents }) });
}
