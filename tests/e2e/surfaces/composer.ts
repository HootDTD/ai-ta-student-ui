import { expect } from "@playwright/test";
import { button, question, tile } from "../support/composer";
import { closeWith } from "../support/whiteboard";
import { drawBox, onHome } from "./onHome";

export const COMPOSER = onHome([
  { name: "empty", act: async () => {} },
  { name: "attached", seeded: true, act: (page) => button(page, "Attach").click() },
  { name: "draft", seeded: true, act: (page) => expect(tile(page)).toBeVisible() },
  {
    name: "edits-not-attached",
    seeded: true,
    act: async (page) => {
      await button(page, "Attach").click();
      await tile(page).click();
      await drawBox(page);
      await closeWith(page, "Cancel");
    },
  },
  {
    name: "removed",
    seeded: true,
    act: (page) => button(page, "Delete").click(),
  },
  {
    name: "long-question",
    seeded: true,
    act: async (page) => {
      await button(page, "Attach").click();
      await question(page).fill("Why does the pressure fall where the pipe narrows?\n".repeat(30));
      await question(page).evaluate((field) => { field.scrollTop = 200; });
    },
  },
]);
