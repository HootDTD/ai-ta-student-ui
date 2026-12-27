import { join } from "node:path";
import { expect, type LaunchOptions, type Page } from "@playwright/test";
import { button } from "./composer";
import { routeRealtime } from "./realtime";
import { signIn } from "./signIn";
import { board } from "./whiteboard";

declare global {
  interface Window {
    microphones: MediaStreamTrack[];
    audioContexts: AudioContext[];
    announced: string[];
  }
}

const MIC = /^(Talk|Stop recording)$/;

export const composer = (page: Page) => page.locator(".composer");
export const mic = (page: Page) => composer(page).getByRole("button", { name: MIC });
export const boardMic = (page: Page) => board(page).getByRole("button", { name: MIC });
export const voiceStatus = (page: Page) => composer(page).locator(".voice").getByRole("status");
export const notice = (page: Page) => page.getByRole("dialog", { name: "Talk through your work" });
export const transcript = (page: Page) => page.locator(".board-transcript");

/** For `test.use({ launchOptions })`: Chromium's fake microphone plays this file of `fixtures/` in a loop. */
export const fakeMicrophone = (fixture: string): LaunchOptions => ({
  args: [
    "--use-fake-device-for-media-stream",
    "--use-fake-ui-for-media-stream",
    `--use-file-for-fake-audio-capture=${join(__dirname, "..", "fixtures", fixture)}`,
  ],
});

/** Keeps the microphone tracks, audio contexts and announcements of the page where a test can look at them. */
async function watch(page: Page, processing: MediaTrackConstraints) {
  await page.addInitScript((changed) => {
    window.microphones = [];
    window.audioContexts = [];
    window.announced = [];
    const devices = navigator.mediaDevices;
    const open = devices.getUserMedia.bind(devices);
    devices.getUserMedia = async () => {
      const stream = await open({ audio: { channelCount: 1, ...changed } });
      window.microphones.push(...stream.getAudioTracks());
      return stream;
    };
    window.AudioContext = class extends AudioContext {
      constructor() {
        super();
        window.audioContexts.push(this);
      }
    };
    const record = () => {
      for (const region of document.querySelectorAll<HTMLElement>(".voice [role=status], [role=alert], [aria-live=assertive]")) {
        const text = region.innerText.trim();
        if (text !== "" && window.announced.at(-1) !== text) window.announced.push(text);
      }
    };
    new MutationObserver(record).observe(document, { childList: true, subtree: true, characterData: true });
  }, processing);
}

/** The chat home with a scripted provider that answers each phrase with the next transcript. */
export async function openHome(page: Page, transcripts: string[] = [], processing: MediaTrackConstraints = {}) {
  await watch(page, processing);
  const realtime = await routeRealtime(page, transcripts);
  await signIn(page);
  await expect(mic(page)).toBeVisible();
  return realtime;
}

export async function listen(page: Page) {
  await mic(page).click();
  if (await button(page, "Use voice").isVisible()) await button(page, "Use voice").click();
  await expect(voiceStatus(page)).toHaveText("Listening", { timeout: 10_000 });
}

/** What the microphone hears: loudness in dB per stretch of seconds. The last one goes on in real time.
 * Talk has a pause in every second, or the phrase detector would learn it as noise. */
export const HEARD = { nothing: -Infinity, room: -65, quiet: -50, speech: -25 };

/** Loads this in place of the audio worklet. A worklet's request does not go through `page.route`. */
export const replaceWorklet = (page: Page, url: string) =>
  page.addInitScript((replacement) => {
    const { addModule } = AudioWorklet.prototype;
    AudioWorklet.prototype.addModule = function () { return addModule.call(this, replacement); };
  }, url);

/** The audio code never finishes loading, as on a very slow network. */
export const stallWorklet = (page: Page) =>
  page.addInitScript(() => { AudioWorklet.prototype.addModule = () => new Promise(() => undefined); });

/** Makes the microphone report these levels at once, so ten minutes pass in a moment. */
export const hear = (page: Page, stretches: [level: keyof typeof HEARD, seconds: number][]) =>
  replaceWorklet(page, `data:text/javascript,${encodeURIComponent(`
      const chunks = ${JSON.stringify(stretches)}.flatMap(([level, seconds]) => Array(Math.round(seconds * 10)).fill(level));
      const LEVELS = ${JSON.stringify(Object.fromEntries(Object.entries(HEARD).map(([name, decibels]) => [name, 10 ** (decibels / 20)])))};
      const CHUNK_FRAMES = sampleRate / 10;
      registerProcessor("pcm-capture", class extends AudioWorkletProcessor {
        sent = 0;
        post(level) {
          const startFrame = this.sent * CHUNK_FRAMES;
          const isPause = (level === "speech" || level === "quiet") && this.sent % 10 === 9;
          this.sent += 1;
          const loudness = LEVELS[isPause ? "room" : level];
          this.port.postMessage({ samples: new Float32Array(1), startFrame, endFrame: startFrame + CHUNK_FRAMES, rms: loudness, speechBand: loudness });
        }
        process() {
          this.origin ??= currentFrame;
          for (const level of chunks.splice(0)) this.post(this.last = level);
          if ((currentFrame - this.origin) / CHUNK_FRAMES > (this.beats ??= 0)) { this.beats += 1; this.post(this.last); }
          return true;
        }
      });`)}`);

export const failMicrophone = (page: Page, error: string) =>
  page.evaluate((name) => {
    navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException("raw", name));
  }, error);

export const microphoneStates = (page: Page) =>
  page.evaluate(() => window.microphones.map(({ readyState, enabled }) => (readyState === "live" && !enabled ? "disabled" : readyState)));

export const expectReleased = (page: Page) =>
  expect.poll(() => microphoneStates(page), { timeout: 1_000 }).toEqual(["ended"]);

export const announcements = (page: Page) => page.evaluate(() => window.announced);

/** The height of the bars in the level meter, in pixels. */
export const meterHeight = (page: Page) =>
  composer(page).locator("canvas").evaluate((canvas) => {
    if (!(canvas instanceof HTMLCanvasElement)) throw new Error("The voice bar has no meter");
    const { width, height } = canvas;
    const pixels = canvas.getContext("2d")!.getImageData(0, 0, width, height).data;
    const rows = Array.from({ length: height }, (_, row) => row).filter((row) =>
      Array.from({ length: width }, (_, column) => pixels[(row * width + column) * 4 + 3]).some((alpha) => alpha > 128));
    return rows.length / window.devicePixelRatio;
  });
