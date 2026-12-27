import { once } from "node:events";
import { createServer, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import { expect, test, type Page } from "@playwright/test";
import { button, expectShapes, question, readDraft, tile } from "../support/composer";
import { resetMock } from "../support/mock";
import { failMicrophone, fakeMicrophone, mic, openHome, voiceStatus } from "../support/voice";
import { board } from "../support/whiteboard";
import { alert, ASK, KEPT } from "../support/work";
import { expectAnswered, onEachDevice } from "./student";

test.use({ launchOptions: fakeMicrophone("tone-bursts.wav") });
test.beforeEach(resetMock);

const SPOKEN = "water enters here";
const TOKEN = "**/api/speech/token";

/** Answers the next question over a connection that says it is reading, and then breaks when told to. */
async function cutTheAnswer(page: Page) {
  const opened = Promise.withResolvers<ServerResponse>();
  const server = createServer((_, response) => {
    response.writeHead(200, { "Content-Type": "text/event-stream" });
    response.write('event: status\ndata: {"stage": "understanding", "message": "Reading your work..."}\n\n');
    opened.resolve(response);
  });
  await once(server.listen(0, "127.0.0.1"), "listening");
  const { port } = server.address() as AddressInfo;
  await page.route(ASK, (route) => route.continue({ url: `http://127.0.0.1:${port}/` }), { times: 1 });
  return async () => {
    (await opened.promise).destroy();
    server.close();
  };
}

onEachDevice((studentOn) => {
  test("C-7: the microphone is denied, and typing still works", async ({ page }) => {
    await openHome(page);
    await failMicrophone(page, "NotAllowedError");
    const student = studentOn(page);
    await student.press(mic(page));
    await student.press(button(page, "Use voice"));
    await expect(alert(page, "Microphone access is blocked.")).toBeVisible();
    await question(page).fill("Why does pressure fall?");
    expect((await student.send()).question).toBe("Why does pressure fall?");
    await expectAnswered(page);
  });

  test("V-2: a slow connection loses none of the first words", async ({ page }) => {
    const realtime = await openHome(page, [SPOKEN]);
    const connected = Promise.withResolvers<void>();
    await page.route(TOKEN, async (route) => {
      await connected.promise;
      await route.fallback();
    });
    await studentOn(page).talk();
    await expect(voiceStatus(page)).toHaveText("Listening");
    await page.waitForTimeout(2_000);
    expect(realtime.seen).toEqual({ connections: 0, audioBytes: 0, commits: 0 });
    connected.resolve();
    await expect(question(page)).toHaveValue(SPOKEN);
    expect(realtime.seen.audioBytes).toBeGreaterThan(2 * 24_000 * 2);
  });

  test("the network is cut while recording, and every word arrives", async ({ page }) => {
    const realtime = await openHome(page, [SPOKEN, "and speeds up"]);
    const student = studentOn(page);
    await student.talk();
    await expect(question(page)).toHaveValue(SPOKEN, { timeout: 10_000 });
    realtime.holdCompleted();
    await page.route(TOKEN, (route) => route.abort());
    await realtime.drop();
    await expect(voiceStatus(page)).toHaveText("Reconnecting. Still recording.");
    await expect(question(page)).toHaveValue(SPOKEN);
    await page.unroute(TOKEN);
    await expect(question(page)).toHaveValue(`${SPOKEN} and speeds up`, { timeout: 15_000 });
    expect((await student.send()).work?.speech.map(({ text }) => text)).toEqual([SPOKEN, "and speeds up"]);
    await expectAnswered(page);
  });

  test("C-6: the network is cut during Send, and the turn comes back whole", async ({ page }) => {
    await openHome(page, [SPOKEN]);
    const student = studentOn(page);
    await student.speak(SPOKEN);
    await student.sketch();
    const cut = await cutTheAnswer(page);
    const first = await student.send();
    await expect(page.getByText("Reading your work").first()).toBeVisible();
    await cut();
    await expect(alert(page, KEPT)).toBeVisible();
    await expect(question(page)).toHaveValue(SPOKEN);
    await expect(tile(page)).toBeVisible();
    expect(await student.send()).toEqual(first);
    await expectAnswered(page);
  });

  test("C-10: a reload in the middle of a turn loses nothing", async ({ page }) => {
    await openHome(page, [SPOKEN]);
    const student = studentOn(page);
    await student.speak(SPOKEN);
    await student.sketch();
    await expectShapes(page, 1);
    const before = await readDraft(page);
    await page.reload();
    await expect(question(page)).toHaveValue(SPOKEN);
    expect(await readDraft(page)).toEqual(before);
    await student.press(button(page, "Attach"));
    expect((await student.send()).work).toMatchObject({ ink: [{ kind: "ink" }], speech: [{ text: SPOKEN }] });
    await expectAnswered(page);
  });

  test("W-7: Escape ten times keeps the board and its ink, and Back keeps the draft", async ({ page }) => {
    await openHome(page);
    const student = studentOn(page);
    await student.openBoard();
    await student.stroke();
    for (let press = 0; press < 10; press += 1) await page.keyboard.press("Escape");
    await expect(board(page)).toBeVisible();
    const shapes = await expectShapes(page, 1);
    await page.goBack();
    await expect(board(page)).toBeHidden();
    await expect(page.getByText("Draft, not attached")).toBeVisible();
    expect(await expectShapes(page, 1)).toEqual(shapes);
  });
});
