import { expect, test, type Page } from "@playwright/test";
import { button, send, tile } from "./support/composer";
import { MOCK_URL, resetMock, setMock } from "./support/mock";
import { signIn } from "./support/signIn";
import { closeWith, drawWithMouse, openSketch } from "./support/whiteboard";

/** The mock's reading of any sketch, as `readingToText` writes it. */
const READ = "A1 v1 = A2 v2\nv2 = 4 v1\nDrawing: a pipe that narrows from left to right, in ink";

const answer = (page: Page) => page.getByRole("textbox", { name: /^Say which formula/ });

test.beforeEach(async () => {
  await resetMock();
  await setMock("stages=1,2,3,4,5");
});

/** A Guided session (stage 2) of the signed-in student, opened on its own page. */
async function openGuided(page: Page) {
  await signIn(page);
  const started = await fetch(`${MOCK_URL}/apollo/sessions`, {
    method: "POST",
    headers: { Authorization: "Bearer e2e", "Content-Type": "application/json" },
    body: JSON.stringify({ search_space_id: 101, concept_id: 14, difficulty: "intro", problem_id: "ibp_x_e_x", stage: 2 }),
  });
  const { session_id: sessionId } = (await started.json()) as { session_id: number };
  await page.goto(`/apollo?session=${sessionId}&class=101`);
  await answer(page).waitFor();
}

async function sketchAndFinish(page: Page) {
  await openSketch(page);
  await drawWithMouse(page, [500, 400], [700, 400]);
  await closeWith(page, "Done");
}

test("a sketch is read into the box, and the level gets it as the typed answer", async ({ page }) => {
  await openGuided(page);
  const turns: string[] = [];
  page.on("request", (request) => {
    const body = request.postData() ?? "";
    // The level's own opening turn goes to the same address.
    if (request.url().includes("/practice/turn") && body.includes('"answer"')) turns.push(body);
  });

  await sketchAndFinish(page);

  await expect(answer(page)).toHaveValue(READ);
  await expect(tile(page)).toHaveCount(0);
  await expect(page.getByText("Hoot wasn't sure of one line, so check it before you send.")).toBeVisible();
  expect(turns).toEqual([]);

  await send(page).click();
  await expect.poll(() => turns.length).toBe(1);
  expect(JSON.parse(turns[0])).toMatchObject({ action: "answer", message: READ });
  await expect(answer(page)).toHaveValue("");
});

test("a sketch that was not read stays, and can be read again", async ({ page }) => {
  await openGuided(page);
  await setMock("reading=502");
  await sketchAndFinish(page);

  await expect(page.getByRole("alert").filter({ hasText: "Your sketch couldn't be read just now." })).toBeVisible();
  await expect(tile(page)).toBeVisible();
  await expect(answer(page)).toHaveValue("");

  await setMock("reading=unreadable");
  await button(page, "Try again").click();
  await expect(page.getByRole("alert").filter({ hasText: "Hoot couldn't read this sketch." })).toBeVisible();
  await expect(button(page, "Try again")).toHaveCount(0);

  await setMock("reading=on");
  await button(page, "Read into my answer").click();
  await expect(answer(page)).toHaveValue(READ);
  await expect(tile(page)).toHaveCount(0);
});
