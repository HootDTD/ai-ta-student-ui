import { expect, test, type Page } from "@playwright/test";
import { axeViolations } from "./support/axe";
import { MOCK_URL, resetMock, setMock } from "./support/mock";
import { signIn } from "./support/signIn";

// The mock's three intro problems of Integration by Parts. All were attempted in Teach Apollo, the first two graded.
const X_E_X = "ibp_x_e_x";
const X_COS_X = "ibp_x_cos_x";
const X_LN_X = "ibp_x_ln_x_latex";

test.beforeEach(async () => {
  await resetMock();
  await setMock("stages=1,2,3,4,5");
});

async function startSession(problemId: string, stage: number): Promise<number> {
  const response = await fetch(`${MOCK_URL}/apollo/sessions`, {
    method: "POST",
    headers: { Authorization: "Bearer e2e", "Content-Type": "application/json" },
    body: JSON.stringify({ search_space_id: 101, concept_id: 14, difficulty: "intro", problem_id: problemId, stage }),
  });
  return ((await response.json()) as { session_id: number }).session_id;
}

const rows = (page: Page) => page.getByRole("list", { name: "Problems" }).locator(":scope > li");

async function openProblems(page: Page, query = "concept=14&difficulty=intro") {
  await page.goto(`/apollo?class=101&${query}`);
  await expect(page.getByRole("heading", { name: "Pick a problem" })).toBeAttached();
}

async function expand(page: Page, index: number) {
  const row = rows(page).nth(index);
  await row.getByRole("button", { name: "All levels" }).click();
  return row.getByRole("list");
}

/** The bodies of the start requests the page sends from now on. */
function startsFrom(page: Page): string[] {
  const starts: string[] = [];
  page.on("request", (request) => {
    if (request.method() === "POST" && new URL(request.url()).pathname === "/api/apollo/sessions") {
      starts.push(request.postData() ?? "");
    }
  });
  return starts;
}

const onSession = (id: number | string) => new RegExp(`session=${id}(&|$)`);

test("every problem of the difficulty is listed, the open one first", async ({ page }) => {
  await signIn(page);
  await startSession(X_LN_X, 2);
  await openProblems(page);

  await expect(rows(page)).toHaveCount(3);
  await expect(rows(page).nth(0)).toContainText("In progress: Guided");
  await expect(rows(page).nth(0).getByRole("button", { name: "Continue Guided", exact: true })).toBeVisible();
  await expect(rows(page).nth(1)).toContainText("Already attempted: Teach Apollo (Advanced)");
  await expect(rows(page).nth(2)).toContainText("Already attempted: Teach Apollo (Intermediate)");
});

test("a finished problem starts at whichever level the student picks", async ({ page }) => {
  await signIn(page);
  await openProblems(page);
  const starts = startsFrom(page);

  await expect(rows(page).nth(0)).toContainText("Already attempted: Teach Apollo (Advanced)");
  await expect(rows(page).nth(0).getByRole("button", { name: "Start Exam", exact: true })).toBeVisible();
  const levels = await expand(page, 0);
  await expect(levels.getByRole("listitem")).toHaveCount(5);
  await expect(levels.getByRole("button", { name: "Do again Teach Apollo" })).toBeEnabled();
  await levels.getByRole("button", { name: "Start Walkthrough" }).click();

  await expect(page).toHaveURL(/session=\d+/);
  expect(starts.map((body) => JSON.parse(body))).toMatchObject([{ problem_id: X_E_X, stage: 1 }]);
});

test("Continue on the open problem returns to its session without starting one", async ({ page }) => {
  await signIn(page);
  const sessionId = await startSession(X_LN_X, 2);
  await openProblems(page);
  const starts = startsFrom(page);

  await rows(page).nth(0).getByRole("button", { name: "Continue Guided", exact: true }).click();

  await expect(page).toHaveURL(onSession(sessionId));
  expect(starts).toEqual([]);
});

test("starting with a problem open asks first", async ({ page }) => {
  await signIn(page);
  await startSession(X_LN_X, 2);
  await openProblems(page);
  const starts = startsFrom(page);
  const start = rows(page).nth(1).getByRole("button", { name: "Start Exam", exact: true });
  const question = page.getByRole("alertdialog", { name: "Starting a new problem ends the one you have open." });

  await start.click();
  await question.getByRole("button", { name: "Keep it" }).click();
  await expect(question).toHaveCount(0);
  await expect(start).toBeFocused();
  expect(starts).toEqual([]);

  await start.click();
  await question.getByRole("button", { name: "Start new" }).click();
  await expect(page).toHaveURL(/session=\d+/);
  expect(starts.map((body) => JSON.parse(body))).toMatchObject([{ problem_id: X_E_X, stage: 5 }]);
});

test("finished sessions open again as their recap and Exam report", async ({ page }) => {
  await signIn(page);
  await setMock("finished=1");
  const guided = await startSession(X_COS_X, 2);
  const exam = await startSession(X_COS_X, 5);
  await setMock("finished=0");

  await openProblems(page);
  await (await expand(page, 1)).getByRole("link", { name: "View what you did at Guided" }).click();
  await expect(page).toHaveURL(onSession(guided));
  await expect(page.getByRole("heading", { name: "Guided finished" })).toBeVisible();

  await openProblems(page);
  await (await expand(page, 1)).getByRole("link", { name: "View feedback at Exam" }).click();
  await expect(page).toHaveURL(onSession(exam));
  await expect(page.getByText("Exam grade")).toBeVisible();
});

test("Teach Apollo feedback opens under its level", async ({ page }) => {
  await signIn(page);
  await openProblems(page);
  const levels = await expand(page, 0);
  const view = levels.getByRole("button", { name: "View feedback at Teach Apollo" });

  await view.click();

  await expect(view).toHaveAttribute("aria-expanded", "true");
  await expect(levels.getByText("Your feedback")).toBeVisible();
  await expect(levels.getByText("for the right reason")).toBeVisible();
});

test("a problem open in another difficulty or concept is one link away", async ({ page }) => {
  await signIn(page);
  const sessionId = await startSession(X_E_X, 2);

  await openProblems(page, "concept=14&difficulty=hard");
  await expect(page.getByText("You have a problem open in intro problems:")).toBeVisible();

  await openProblems(page, "concept=11&difficulty=intro");
  await expect(page.getByText("You have a problem open in Integration by Parts:")).toBeVisible();
  await page.getByRole("button", { name: "Continue Guided" }).click();
  await expect(page).toHaveURL(onSession(sessionId));
});

test("a course without levels keeps its plain list", async ({ page }) => {
  await setMock("stages=off");
  await signIn(page);
  await page.goto("/apollo?class=101&concept=14&difficulty=intro");

  await expect(page.getByRole("button", { name: "Surprise me" })).toBeEnabled();
  await expect(page.getByRole("button", { name: /^Start teaching:/ })).toHaveCount(3);
  await expect(page.getByRole("button", { name: "All levels" })).toHaveCount(0);
});

test("the list fits a phone", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 });
  await signIn(page);
  await startSession(X_LN_X, 2);
  await openProblems(page);
  const levels = await expand(page, 1);
  await expect(levels).toBeVisible();

  const overflow = await page
    .locator(".apollo-browse .scroller")
    .evaluate((el) => el.scrollWidth - el.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
  for (const button of await rows(page).nth(1).getByRole("button").all()) {
    // A text link is shorter than the target its ::after widens.
    const height = await button.evaluate((el) => {
      const after = getComputedStyle(el, "::after");
      const grow = after.content === "none" ? 0 : -(parseFloat(after.top) + parseFloat(after.bottom));
      return el.getBoundingClientRect().height + grow;
    });
    expect(height).toBeGreaterThanOrEqual(44);
  }
});

test("the list with a row open has no accessibility violations", async ({ page }) => {
  await signIn(page);
  await startSession(X_LN_X, 2);
  await openProblems(page);
  await expect(await expand(page, 1)).toBeVisible();
  // Colour contrast is only meaningful once the view has faded in.
  await expect
    .poll(() =>
      page.locator(".apollo-browse__view").evaluateAll((views) => views.every((v) => getComputedStyle(v).opacity === "1")),
    )
    .toBe(true);

  expect(await axeViolations(page, ".apollo-browse__concept")).toEqual([]);
});
