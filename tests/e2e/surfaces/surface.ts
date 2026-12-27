import type { Page } from "@playwright/test";

/** One state of the inputs that a person or axe looks at. `moves`: it never stands still, so it is looked at as it is. */
export type Surface = { name: string; moves?: true; show: (page: Page) => Promise<void> };
