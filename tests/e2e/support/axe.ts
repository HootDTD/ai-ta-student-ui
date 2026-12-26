import { AxeBuilder } from "@axe-core/playwright";
import type { Page } from "@playwright/test";

export const axeViolations = async (page: Page, part = "html") => (await new AxeBuilder({ page }).include(part).analyze()).violations;
