import type { Page } from "@playwright/test";
import { seedDraft } from "../support/composer";
import { FORTY_SHAPES } from "../support/shapes";
import { signIn } from "../support/signIn";
import { canvas, centerOf, drawRect } from "../support/whiteboard";
import type { Surface } from "./surface";

type HomeState = { name: string; seeded?: boolean; act: (page: Page) => Promise<void> };

export const drawBox = async (page: Page) => {
  const [x, y] = await centerOf(canvas(page));
  await drawRect(page, [x - 90, y - 50], [x + 90, y + 50]);
};

/** States reached from the signed-in chat home, with forty shapes in the draft when `seeded`. */
export const onHome = (states: HomeState[]): Surface[] =>
  states.map(({ name, seeded, act }) => ({
    name,
    show: async (page) => {
      if (seeded) await seedDraft(page, FORTY_SHAPES, "Why does the pressure fall here?");
      await signIn(page);
      await act(page);
    },
  }));
