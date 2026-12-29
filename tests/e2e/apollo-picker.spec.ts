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
  return row.getByRole("list", { name: "Levels" });
}

const slider = (page: Page) => page.getByRole("slider", { name: "Choose your level" });

/** Moves the slider by the keyboard, as a student can: to its first stop (Walkthrough), then `steps` levels up. */
async function setLevel(page: Page, steps: number) {
  await slider(page).press("Home");
  for (let i = 0; i < steps; i += 1) await slider(page).press("ArrowRight");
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
  await expect(rows(page).nth(1)).toContainText("Teach Apollo · graded Advanced");
  await expect(rows(page).nth(2)).toContainText("Teach Apollo · graded Intermediate");
});

test("the slider sets what every row starts and never hides a problem", async ({ page }) => {
  await signIn(page);
  await openProblems(page, "concept=14&difficulty=standard");
  const starts = startsFrom(page);
  await expect(rows(page)).toHaveCount(3);

  await setLevel(page, 0);

  await expect(slider(page)).toHaveAttribute("aria-valuetext", "Walkthrough");
  await expect(rows(page)).toHaveCount(3);
  await expect(page.getByRole("button", { name: "Start Walkthrough", exact: true })).toHaveCount(2);
  // The third problem has no steps written, so it offers the nearest level it has and says why.
  await expect(rows(page).nth(2)).toContainText("No Walkthrough for this problem yet.");
  await expect(rows(page).nth(2).getByRole("button", { name: "Start Teach Apollo", exact: true })).toBeVisible();
  await expect(await expand(page, 2)).toHaveCount(1);
  await expect(rows(page).nth(2)).toContainText("Walkthrough, Guided and Coached aren’t written for this problem yet.");

  await rows(page).nth(0).getByRole("button", { name: "Start Walkthrough", exact: true }).click();
  await expect(page).toHaveURL(/session=\d+/);
  expect(starts.map((body) => JSON.parse(body))).toMatchObject([{ stage: 1 }]);
});

test("the slider stays where the student left it", async ({ page }) => {
  await signIn(page);
  await openProblems(page);
  await setLevel(page, 1);
  await expect(rows(page).nth(0).getByRole("button", { name: "Start Guided", exact: true })).toBeVisible();

  await page.getByRole("tab", { name: "standard" }).click();
  await expect(rows(page).nth(0).getByRole("button", { name: "Start Guided", exact: true })).toBeVisible();
  await page.reload();
  await expect(slider(page)).toHaveAttribute("aria-valuetext", "Guided");
});

test("a long statement opens in place without opening the levels", async ({ page }) => {
  await signIn(page);
  await openProblems(page, "concept=14&difficulty=standard");
  const row = rows(page).nth(2);
  await expect(row.locator(".apollo-browse__text")).toHaveAttribute("data-clamped", "true");

  await row.getByRole("button", { name: "Show full problem" }).click();

  await expect(row.getByRole("button", { name: "Show less" })).toHaveAttribute("aria-expanded", "true");
  await expect(row.locator(".apollo-browse__text")).not.toHaveAttribute("data-clamped", "true");
  await expect(row.getByRole("button", { name: "All levels" })).toHaveAttribute("aria-expanded", "false");
});

test("a finished problem starts at whichever level the student picks", async ({ page }) => {
  await signIn(page);
  await openProblems(page);
  const starts = startsFrom(page);

  await expect(rows(page).nth(0)).toContainText("Teach Apollo · graded Advanced");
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

test("a level under All levels also asks before ending the open session", async ({ page }) => {
  await signIn(page);
  await startSession(X_LN_X, 2);
  await openProblems(page);
  const starts = startsFrom(page);
  const levels = await expand(page, 1);

  await levels.getByRole("button", { name: "Start Walkthrough" }).click();
  const question = levels.getByRole("alertdialog", { name: "Starting a new problem ends the one you have open." });
  await expect(question).toBeVisible();
  expect(starts).toEqual([]);

  await question.getByRole("button", { name: "Start new" }).click();
  await expect(page).toHaveURL(/session=\d+/);
  expect(starts.map((body) => JSON.parse(body))).toMatchObject([{ problem_id: X_E_X, stage: 1 }]);
});

test("moving the question to another button keeps focus on the new question", async ({ page }) => {
  await signIn(page);
  await startSession(X_LN_X, 2);
  await openProblems(page);

  await rows(page).nth(1).getByRole("button", { name: "Start Exam", exact: true }).click();
  await rows(page).nth(2).getByRole("button", { name: "Start Exam", exact: true }).click();

  await expect(page.getByRole("alertdialog")).toHaveCount(1);
  await expect(rows(page).nth(2).getByRole("button", { name: "Keep it" })).toBeFocused();
});

test("one row is open at a time, and none after changing difficulty", async ({ page }) => {
  await signIn(page);
  await openProblems(page);
  const open = page.getByRole("button", { name: "Hide levels" });

  await expand(page, 0);
  await expand(page, 1);
  await expect(open).toHaveCount(1);
  await expect(rows(page).nth(0).getByRole("button", { name: "All levels" })).toHaveAttribute("aria-expanded", "false");

  await page.getByRole("tab", { name: "hard" }).click();
  await expect(rows(page)).toHaveCount(2);
  await page.getByRole("tab", { name: "intro" }).click();
  await expect(rows(page)).toHaveCount(3);
  await expect(open).toHaveCount(0);
});

test("Back to problems asks for no level", async ({ page }) => {
  await signIn(page);
  const sessionId = await startSession(X_E_X, 2);
  await page.goto(`/apollo?session=${sessionId}&class=101`);

  await page.getByRole("button", { name: "Back to problems" }).click();

  await expect(page.getByRole("heading", { name: "Pick a problem" })).toBeAttached();
  await expect(page).toHaveURL(/concept=14/);
  expect(new URL(page.url()).searchParams.has("stage")).toBe(false);
});

test("finished sessions open again as their recap and Exam report", async ({ page }) => {
  await signIn(page);
  await setMock("finished=1");
  const guided = await startSession(X_COS_X, 2);
  const exam = await startSession(X_COS_X, 5);
  await setMock("finished=0");

  await openProblems(page);
  await rows(page).nth(1).getByRole("link", { name: /^Guided\. View what you did/ }).click();
  await expect(page).toHaveURL(onSession(guided));
  await expect(page.getByRole("heading", { name: "Guided finished" })).toBeVisible();

  await openProblems(page);
  await rows(page).nth(1).getByRole("link", { name: /^Exam.*View feedback/ }).click();
  await expect(page).toHaveURL(onSession(exam));
  await expect(page.getByText("Exam grade")).toBeVisible();
});

test("Teach Apollo feedback opens in one click from the row", async ({ page }) => {
  await signIn(page);
  await openProblems(page);
  const row = rows(page).nth(0);
  const view = row.getByRole("button", { name: /^Teach Apollo · graded Advanced\. View feedback/ });

  await view.click();

  await expect(view).toHaveAttribute("aria-expanded", "true");
  await expect(row.getByText("Your feedback")).toBeVisible();
  await expect(row.getByText("for the right reason")).toBeVisible();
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
  await expect(page.getByRole("slider")).toHaveCount(0);
});

/** The text box of a control and the area a tap reaches it by: its `::after`, placed and moved as styled. */
function tapTarget(control: Element) {
  const box = control.getBoundingClientRect();
  const after = getComputedStyle(control, "::after");
  if (after.content === "none") return { box, top: box.top, bottom: box.bottom };
  const moved = after.transform === "none" ? 0 : new DOMMatrixReadOnly(after.transform).m42;
  // An absolute child is placed from inside the border.
  const top = box.top + parseFloat(getComputedStyle(control).borderTopWidth) + parseFloat(after.top) + moved;
  return { box, top, bottom: top + parseFloat(after.height) };
}

test("the list fits a phone", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 });
  await signIn(page);
  // A finished level, so the row holds a real link as well as buttons.
  await setMock("finished=1");
  await startSession(X_E_X, 2);
  await setMock("finished=0");
  await startSession(X_LN_X, 2);
  await openProblems(page);
  await expand(page, 1);
  await expect(rows(page).nth(1).getByRole("link", { name: /^Guided\. View what you did/ })).toBeVisible();

  const overflow = await page
    .locator(".apollo-browse .scroller")
    .evaluate((el) => el.scrollWidth - el.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
  const row = rows(page).nth(1);
  for (const control of [...(await row.getByRole("button").all()), ...(await row.getByRole("link").all())]) {
    const { box, top, bottom } = await control.evaluate(tapTarget);
    const name = await control.textContent();
    expect(bottom - top, `${name}: height`).toBeGreaterThanOrEqual(44);
    expect(top, `${name}: starts at or above its text`).toBeLessThanOrEqual(box.top + 0.5);
    expect(bottom, `${name}: ends at or below its text`).toBeGreaterThanOrEqual(box.bottom - 0.5);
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
