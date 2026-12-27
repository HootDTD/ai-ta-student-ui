import { expect, test, type Page, type Request } from "@playwright/test";
import { button, expectShapes, question } from "../support/composer";
import { chip, follow, hootCard } from "../support/live";
import { resetMock } from "../support/mock";
import { fakeMicrophone, listen, mic, openHome } from "../support/voice";
import { closeWith, drawWithMouse, openSketch } from "../support/whiteboard";
import { answered, pressSend } from "../support/work";

test.use({ launchOptions: fakeMicrophone("tone-bursts.wav") });
test.beforeEach(resetMock);

const SPOKEN = "water enters here";
const PNG = /data:image\/png;base64,[\w+/=]+/g;
const CARRY_WORK = ["/api/ask/stream", "/api/live/observe"];
const LOCAL_KEYS = [
  "hoot_auth_session_v1", "hoot_voice_notice", "hoot_live_notice", "hoot_pencil", "hoot_keep_tool", "hoot_character_keys",
  "hoot_rail_folded_v1", "theme",
];

async function expectNoAudioStored(page: Page) {
  const { local, session, databases, cached } = await page.evaluate(async () => ({
    local: { ...localStorage },
    session: { ...sessionStorage },
    databases: await indexedDB.databases(),
    cached: await caches.keys(),
  }));
  expect(LOCAL_KEYS).toEqual(expect.arrayContaining(Object.keys(local)));
  expect(["hoot_work_draft_v1"]).toEqual(expect.arrayContaining(Object.keys(session)));
  expect({ databases, cached }).toEqual({ databases: [], cached: [] });
  const stored = JSON.stringify({ local, session });
  expect(stored).not.toContain("data:");
  expect(stored.length).toBeLessThan(5_000);
}

test("P-1, P-6: a whole turn leaves no recording anywhere, and only Send and Live carry the work", async ({ page }) => {
  const sent: Request[] = [];
  page.on("request", (request) => { if (request.postData() !== null) sent.push(request); });
  const realtime = await openHome(page, [SPOKEN]);
  await listen(page);
  await expect(question(page)).toHaveValue(SPOKEN, { timeout: 10_000 });
  await mic(page).click();
  await openSketch(page);
  await follow(page);
  await drawWithMouse(page, [300, 400], [500, 400]);
  await button(page, "Ask Hoot").click();
  await expect(hootCard(page).locator(".live-remark")).toBeVisible();
  await expect(chip(page)).toHaveText("Hoot: Following");
  await closeWith(page, "Done");
  await expectShapes(page, 1);
  await expectNoAudioStored(page);

  await page.reload();
  await expect(question(page)).toHaveValue(SPOKEN);
  await button(page, "Attach").click();
  await pressSend(page);
  await answered(page);
  await expectNoAudioStored(page);

  expect(realtime.seen.audioBytes).toBeGreaterThan(20_000);
  const carriers = new Set<string>();
  for (const request of sent) {
    expect(request.headers()["content-type"]).toContain("application/json");
    const body = request.postData() ?? "";
    const text = body.replaceAll(PNG, "");
    expect(text).not.toMatch(/data:|audio/);
    expect(text.length).toBeLessThan(5_000);
    if (text !== body || text.includes(SPOKEN) || /"(work|ink|speech|sketch|boardEvents)"/.test(text)) carriers.add(new URL(request.url()).pathname);
  }
  expect([...carriers].sort()).toEqual(CARRY_WORK);
});
