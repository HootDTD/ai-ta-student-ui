import { devices, expect, test, type Page } from "@playwright/test";
import { axeViolations } from "./support/axe";
import { button, question } from "./support/composer";
import { resetMock, setMock } from "./support/mock";
import { signIn } from "./support/signIn";
import { alert } from "./support/work";
import { board, boxOf, canvas, openSketch } from "./support/whiteboard";
import { boardMic, composer, expectReleased, failMicrophone, fakeMicrophone, hear, listen, mic, microphoneStates, notice, openHome, replaceWorklet, stallWorklet, transcript, voiceStatus } from "./support/voice";

test.use({ launchOptions: fakeMicrophone("tone-bursts.wav") });
test.beforeEach(resetMock);

type Stretches = Parameters<typeof hear>[1];

const caption = (page: Page) => composer(page).locator(".voice-caption");

async function start(page: Page) {
  await mic(page).click();
  await button(page, "Use voice").click();
}

async function openHearing(page: Page, stretches: Stretches, transcripts: string[] = []) {
  await hear(page, stretches);
  await openHome(page, transcripts);
  await start(page);
}

test.describe("what the microphone hears", () => {
  const HEARING: { name: string; stretches: Stretches; status: string; hint?: string }[] = [
    { name: "speech", stretches: [["speech", 1]], status: "Listening" },
    { name: "quiet speech", stretches: [["quiet", 5]], status: "Listening", hint: "Too quiet to hear. Move closer to the microphone." },
    { name: "a long silence", stretches: [["room", 9]], status: "Listening", hint: "Still listening. Take your time." },
    { name: "90 s without speech", stretches: [["room", 91]], status: "Listening", hint: "Still there? Recording pauses in 30 seconds." },
    { name: "the last minute", stretches: [["speech", 541]], status: "Listening. 1 minute left" },
    { name: "2 minutes without speech", stretches: [["room", 121]], status: "Paused because nothing was heard for 2 minutes" },
  ];
  for (const { name, stretches, status, hint } of HEARING) {
    test(`${name} is announced as "${status}" and nothing more (V-5, V-16, V-17)`, async ({ page }) => {
      await openHearing(page, stretches);
      await expect(voiceStatus(page)).toHaveText(status);
      await expect(composer(page).locator(".voice-bar").getByText(status)).toBeVisible();
      if (hint === undefined) return;
      await expect(caption(page)).toHaveText(hint);
      await expect(page.locator("[role=status], [role=alert], [aria-live]").filter({ hasText: hint })).toHaveCount(0);
    });
  }

  test("recording stops at 10 minutes and keeps the words (V-5)", async ({ page }) => {
    await openHearing(page, [["speech", 601]], ["so this block slides"]);
    await expect(voiceStatus(page)).toHaveText("Recording stopped at 10 minutes. Your words are kept.", { timeout: 10_000 });
    await expect(question(page)).toHaveValue("so this block slides");
    await expect(mic(page)).toHaveAccessibleName("Talk");
    await expectReleased(page);
  });

  test("hints leave the bar and the text field in place (V-8, V-10)", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await openHearing(page, [["room", 6]]);
    await expect(caption(page)).toHaveText("Start talking. Pause whenever you need to.");
    await expect.poll(async () => (await boxOf(caption(page))).height).toBeCloseTo(52.7, 0);
    const places = async () => [await boxOf(composer(page).locator("canvas")), await boxOf(question(page))];
    let before = await places();
    await expect.poll(async () => {
      const last = before;
      before = await places();
      return JSON.stringify(before) === JSON.stringify(last);
    }).toBe(true);
    await expect(caption(page)).toHaveText("Still listening. Take your time.");
    expect(await places()).toEqual(before);
  });
});

test.describe("a microphone taken away", () => {
  const TAKEN: { reason: string; take: (page: Page) => Promise<void> }[] = [
    { reason: "the microphone was muted", take: (page) => page.evaluate(() => { window.microphones[0].dispatchEvent(new Event("mute")); }) },
    { reason: "the microphone was disconnected", take: (page) => page.evaluate(() => { window.microphones[0].dispatchEvent(new Event("ended")); }) },
    { reason: "the browser stopped the audio", take: (page) => page.evaluate(() => window.audioContexts[0].suspend()) },
  ];
  for (const { reason, take } of TAKEN) {
    test(`pauses because ${reason} (V-6)`, async ({ page }) => {
      await openHome(page);
      await listen(page);
      await take(page);
      await expect(voiceStatus(page)).toHaveText(`Paused because ${reason}`);
      await expectReleased(page);
    });
  }
});

test.describe("a microphone that cannot be opened", () => {
  for (const { error, text } of [
    { error: "NotFoundError", text: "No microphone found. Connect one, or type your question." },
    { error: "NotReadableError", text: "Another app may be using the microphone. Close it, then try again." },
    { error: "NotAllowedError", text: "Microphone access is blocked. Allow it in your browser's site settings." },
  ]) {
    test(`${error} is explained, and Try again hands focus to the mic (E-1, A-2)`, async ({ page }) => {
      await openHome(page);
      await failMicrophone(page, error);
      await start(page);
      await expect(alert(page, text)).toHaveText(`${text} Try again`);
      await button(page, "Try again").focus();
      await page.keyboard.press("Enter");
      await expect(mic(page)).toBeFocused();
      await expect(alert(page, text)).toBeVisible();
      expect(await microphoneStates(page)).toEqual([]);
    });
  }

  for (const { device, advice } of [
    { device: "iPad Pro 11", advice: "Tap the page menu in the address bar, then Website Settings, and allow Microphone." },
    { device: "Desktop Safari", advice: "Open Safari, Settings for This Website, and allow Microphone." },
  ] as const) {
    test.describe(device, () => {
      const { userAgent, hasTouch } = devices[device];
      test.use({ userAgent, hasTouch });
      test("a blocked microphone is explained for this browser (E-1)", async ({ page }) => {
        await openHome(page);
        await failMicrophone(page, "NotAllowedError");
        await start(page);
        await expect(alert(page, `Microphone access is blocked. ${advice}`)).toBeVisible();
      });
    });
  }

  test("audio code that does not load is explained (E-1)", async ({ page }) => {
    await replaceWorklet(page, "/worklets/missing.js");
    await openHome(page);
    await start(page);
    await expect(alert(page, "Speech couldn't start. Check your connection, then try again.")).toBeVisible();
  });

  test("a browser without audio worklets says so and hides the mic (E-1)", async ({ page }) => {
    await page.addInitScript(() => Reflect.deleteProperty(window, "AudioWorkletNode"));
    await openHome(page);
    await start(page);
    await expect(alert(page, "Speech isn't available in this browser. Typing and the whiteboard still work.")).toBeVisible();
    await expect(mic(page)).toHaveCount(0);
  });

  test("a request that never settles can be cancelled (E-3)", async ({ page }) => {
    await openHome(page);
    await page.evaluate(() => { navigator.mediaDevices.getUserMedia = () => new Promise(() => undefined); });
    await start(page);
    await expect(voiceStatus(page)).toHaveText("Waiting for microphone permission");
    await button(page, "Cancel").click();
    await expect(voiceStatus(page)).toBeEmpty();
    await expect(mic(page)).toBeFocused();
    await expect(mic(page)).toHaveAccessibleName("Talk");
  });
});

test.describe("the mark on the mic (V-2, A-6)", () => {
  const busy = (page: Page) => mic(page).locator(".voice-busy");
  const isLive = (page: Page) => mic(page).evaluate((button) => button.hasAttribute("data-recording"));

  test("is a wait, and not the red square, until permission is given", async ({ page }) => {
    await openHome(page);
    await page.evaluate(() => { navigator.mediaDevices.getUserMedia = () => new Promise(() => undefined); });
    await start(page);
    await expect(busy(page)).toBeVisible();
    await expect(voiceStatus(page)).toHaveText("Waiting for microphone permission");
    expect(await isLive(page)).toBe(false);
    await expect(mic(page)).toHaveAccessibleName("Stop recording");
    await mic(page).click();
    await expect(busy(page)).toHaveCount(0);
    await expect(mic(page)).toHaveAccessibleName("Talk");
  });

  test("goes on waiting after permission while the audio code loads, with nothing to pause", async ({ page }) => {
    await stallWorklet(page);
    await openHome(page);
    await start(page);
    await expect(voiceStatus(page)).toHaveText("Starting");
    await expect(busy(page)).toBeVisible();
    expect(await isLive(page)).toBe(false);
    await expect(button(page, "Pause")).toHaveCount(0);
    await mic(page).click();
    await expectReleased(page);
    await expect(voiceStatus(page)).toBeEmpty();
  });

  test("is the square while recording, and a wait again while the transcript is finished", async ({ page }) => {
    const realtime = await openHome(page, ["So this block"]);
    realtime.holdCompleted();
    await listen(page);
    expect(await isLive(page)).toBe(true);
    await expect(busy(page)).toHaveCount(0);
    await expect(composer(page).getByText("So this block")).toBeVisible();
    await mic(page).click();
    await expect(busy(page)).toBeVisible();
    expect(await isLive(page)).toBe(false);
    realtime.releaseNewestFirst();
    await expect(busy(page)).toHaveCount(0);
  });
});

for (const { mode, text } of [
  { mode: "503", text: "Speech is unavailable right now. Typing and the whiteboard still work." },
  { mode: "429", text: "Speech is busy. Try again in a minute." },
]) {
  test(`a token answer of ${mode} is explained and releases the microphone (E-1)`, async ({ page }) => {
    await setMock(`speech=${mode}`);
    await openHome(page);
    await start(page);
    await expect(alert(page, text)).toHaveText(text);
    await expectReleased(page);
  });
}

test("the server is asked once whether speech is available, and without it there is no Talk (V-23)", async ({ page }) => {
  await setMock("speech=off");
  let asked = 0;
  page.on("request", (request) => { if (request.url().endsWith("/api/speech/status")) asked += 1; });
  await signIn(page);
  await expect.poll(() => asked).toBe(1);
  await page.keyboard.press("Alt+KeyM");
  await button(page, "Courses").click();
  await button(page, "New chat").click();
  await expect(question(page)).toBeVisible();
  await expect(notice(page)).toHaveCount(0);
  await expect(mic(page)).toHaveCount(0);
  await expect(button(page, "Talk it through")).toHaveCount(0);
  expect(asked).toBe(1);
});

test("the page allows the microphone for its own origin only (P-8)", async ({ page }) => {
  const response = await page.goto("/");
  expect(response?.headers()["permissions-policy"]).toBe("microphone=(self)");
});

test.describe("the notice", () => {
  test("Talk it through asks first, and Escape goes back to the mic (V-20)", async ({ page }) => {
    await openHome(page);
    await button(page, "Talk it through").click();
    await expect(button(page, "Use voice")).toBeFocused();
    expect(await axeViolations(page, "dialog")).toEqual([]);
    await page.keyboard.press("Escape");
    await expect(notice(page)).toHaveCount(0);
    await expect(mic(page)).toBeFocused();
    await expect(voiceStatus(page)).toBeEmpty();
    expect(await microphoneStates(page)).toEqual([]);
  });

  test("its two actions have equal weight and fit at 320 px (V-20)", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    await openHome(page);
    await mic(page).click();
    await expect(notice(page).locator("> div").last()).toHaveCSS("transform", "none");
    const [use, type] = [await boxOf(button(page, "Use voice")), await boxOf(button(page, "Type instead"))];
    expect(type.width).toBeCloseTo(use.width, 0);
    expect(type.height).toBe(use.height);
    expect(await button(page, "Type instead").evaluate(({ scrollWidth, clientWidth }) => scrollWidth <= clientWidth)).toBe(true);
  });
});

test.describe("layout", () => {
  for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }, { width: 320, height: 640 }]) {
    test(`the bar and the controls fit at ${viewport.width} px without touching each other (V-8, C-2)`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await openHearing(page, [["speech", 541]]);
      await expect(voiceStatus(page)).toHaveText("Listening. 1 minute left");
      const inOrder = async (names: string[]) => {
        const row = await Promise.all(names.map((name) => boxOf(composer(page).getByRole("button", { name, exact: true }))));
        row.slice(1).forEach(({ x }, index) => expect(x).toBeGreaterThanOrEqual(row[index].x + row[index].width));
        expect(row.at(-1)!.x + row.at(-1)!.width).toBeLessThanOrEqual((await boxOf(composer(page))).x + (await boxOf(composer(page))).width);
      };
      await inOrder(["Pause", "Voice options"]);
      await inOrder(["Symbols: special characters", "Add image", "Sketch: open whiteboard", "Stop recording", "Send"]);
      const [status, meter] = [await boxOf(composer(page).locator(".voice-bar__state")), await boxOf(composer(page).locator("canvas"))];
      expect(status.x + status.width).toBeLessThanOrEqual(meter.x);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(viewport.width);
      expect(await axeViolations(page, ".voice")).toEqual([]);
    });
  }

  test("Pause and Resume leave a phone's composer inside the screen (V-8)", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await openHome(page);
    await listen(page);
    const { width } = await boxOf(composer(page));
    await button(page, "Pause").click();
    await expect(voiceStatus(page)).toHaveText("Paused");
    await button(page, "Resume").click();
    await expect(voiceStatus(page)).toHaveText("Listening");
    await expect(button(page, "Pause")).toBeVisible();
    expect((await boxOf(composer(page))).width).toBe(width);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
  });

  for (const width of [1440, 390]) {
    test(`Voice options opens inside the composer at ${width} px (V-22)`, async ({ page }) => {
      await page.setViewportSize({ width, height: 844 });
      await openHome(page);
      await listen(page);
      await button(page, "Voice options").click();
      const [panel, trigger] = [await boxOf(page.getByRole("group", { name: "Voice options" })), await boxOf(button(page, "Voice options"))];
      expect(panel.x + panel.width).toBeCloseTo(trigger.x + trigger.width, 0);
    });
  }

  test("an open transcript hides the hint on an empty board (V-10)", async ({ page }) => {
    await openHome(page);
    await listen(page);
    await openSketch(page);
    const hint = board(page).getByText("Sketch your problem");
    await expect(hint).toBeVisible();
    await transcript(page).click();
    await expect(hint).toBeHidden();
    await transcript(page).click();
    await expect(hint).toBeVisible();
  });

  for (const stretch of [["speech", 541], ["room", 121]] satisfies Stretches) {
    test(`on a phone the board's bar and mic stay on the screen after ${stretch.join(" ")} s (V-8)`, async ({ page }) => {
      await page.setViewportSize({ width: 390, height: 844 });
      await hear(page, [stretch]);
      await openHome(page);
      await openSketch(page);
      await boardMic(page).click();
      await button(page, "Use voice").click();
      await expect(board(page).locator(".board-speech").getByRole("status")).toHaveText(/left$|Paused because/);
      const [paper, bar, talk] = [await boxOf(canvas(page)), await boxOf(board(page).locator(".voice-bar")), await boxOf(boardMic(page))];
      expect(talk.x + talk.width).toBe(paper.width - 12);
      expect(bar.x).toBe(12);
      expect(bar.height).toBeLessThanOrEqual(60);
      const text = await boxOf(board(page).locator(".voice-bar__state"));
      expect(text.y - bar.y).toBeGreaterThanOrEqual(6);
      expect(text.height).toBeLessThan(40);
      const inside = await board(page).locator(".voice-bar").evaluate(({ scrollWidth, clientWidth }) => scrollWidth <= clientWidth);
      expect(inside).toBe(true);
    });
  }

  test.describe("with reduced motion", () => {
    test.use({ contextOptions: { reducedMotion: "reduce" } });
    test("the meter has 5 steps and nothing loops (V-8, A-5)", async ({ page }) => {
      await openHearing(page, [["speech", 1]]);
      await expect(voiceStatus(page)).toHaveText("Listening");
      expect((await boxOf(composer(page).locator("canvas"))).width).toBe(27);
      await expect.poll(() => page.evaluate(() => document.getAnimations().filter(({ playState }) => playState === "running").length)).toBe(0);
    });
  });
});
