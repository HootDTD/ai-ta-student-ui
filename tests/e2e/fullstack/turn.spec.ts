import { expect, test, type Page } from "@playwright/test";
import { button, question } from "../support/composer";
import { chip, follow, hootCard } from "../support/live";
import { routeRealtime } from "../support/realtime";
import { boardMic, fakeMicrophone, mic, transcript } from "../support/voice";
import { closeWith, drawWithMouse, openSketch } from "../support/whiteboard";
import { answered, hootTurn, pressSend, reading, studentTurn, SUMMARY, thumbnail } from "../support/work";
import reaction from "../../fixtures/contract/live.reaction.json";
import { connect, modelRequests } from "./connected";

test.use({ launchOptions: fakeMicrophone("tone-bursts.wav") });

const SPOKEN = "water enters here";
const ANSWER = "The pressure falls";
const PNG = "data:image/png;base64,";

async function drawAndSpeak(page: Page) {
  await drawWithMouse(page, [300, 400], [500, 400]);
  await boardMic(page).click();
  await button(page, "Use voice").click();
  await expect(transcript(page)).toContainText(SPOKEN, { timeout: 10_000 });
  await boardMic(page).click();
}

test("T-1, P-3: a sketched and spoken turn is answered, remembered by a follow-up, and there after a reload", async ({ page }) => {
  const received: Promise<string>[] = [];
  page.on("response", (response) => { if (response.request().resourceType() === "fetch") received.push(response.text()); });
  await routeRealtime(page, [SPOKEN]);
  await connect(page);
  await openSketch(page);
  await drawAndSpeak(page);
  await closeWith(page, "Done");
  const asked = `Is the pressure higher at the outlet? ${crypto.randomUUID()}`;
  await question(page).fill(`${SPOKEN}. ${asked}`);
  await pressSend(page);
  await answered(page);
  await expect(reading(page).getByText(SUMMARY)).toBeVisible();
  await expect(hootTurn(page)).toContainText(ANSWER);
  await expect(page.getByText("couldn't be saved")).toHaveCount(0);
  const [solved] = await modelRequests(page, "solver", asked);
  expect(solved).toContain(PNG);
  expect(solved).toContain(SPOKEN);

  const followUp = `So it falls? ${crypto.randomUUID()}`;
  await question(page).fill(followUp);
  await pressSend(page);
  await answered(page);
  await expect(hootTurn(page)).toHaveCount(2);
  const [solvedNext] = await modelRequests(page, "solver", followUp);
  expect(solvedNext).toContain(asked);

  const bodies = (await Promise.all(received)).join("\n");
  expect(bodies).toContain(SUMMARY);
  expect(bodies).not.toContain("scripted");

  await page.reload();
  await page.getByRole("button", { name: new RegExp(`^${SPOKEN}`) }).first().click();
  await expect(studentTurn(page)).toHaveCount(2);
  await expect(studentTurn(page).first()).toContainText("Spoken for");
  await expect(reading(page).getByText(SUMMARY)).toBeVisible();
  await expect(thumbnail(page).locator("img")).toHaveJSProperty("complete", true);
  expect(await thumbnail(page).locator("img").evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(0);
});

test("L-6: Hoot sees the work, hints from the backend, and Send still gives the cited answer", async ({ page }) => {
  await routeRealtime(page, [SPOKEN]);
  await connect(page);
  await openSketch(page);
  await follow(page);
  await drawAndSpeak(page);
  await button(page, "Ask Hoot").click();
  await expect(hootCard(page).getByText(reaction.text).last()).toBeVisible();
  await expect(chip(page)).toHaveText("Hoot: Following");
  const observed = await modelRequests(page, "structured", "AskedObservation");
  expect(observed.at(-1)).toContain(PNG);
  expect(observed.at(-1)).toContain(SPOKEN);

  await closeWith(page, "Done");
  await expect(question(page)).toHaveValue(SPOKEN);
  await pressSend(page);
  await answered(page);
  await expect(hootTurn(page)).toContainText(ANSWER);
  await expect(hootTurn(page).locator(".sources")).toContainText("Textbook, p. 112");
});

test("a typed question is answered by the backend as before the inputs", async ({ page }) => {
  await connect(page);
  await question(page).fill("Why does pressure fall?");
  expect(await pressSend(page)).not.toHaveProperty("work");
  await answered(page);
  await expect(hootTurn(page)).toContainText(ANSWER);
  await expect(reading(page)).toHaveCount(0);
  await expect(mic(page)).toBeVisible();
});
