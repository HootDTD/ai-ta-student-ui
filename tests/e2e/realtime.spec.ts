import { expect, test, type Page } from "@playwright/test";
import { routeRealtime } from "./support/realtime";

const CHUNK_BYTES = 4_800;
const APPEND = { type: "input_audio_buffer.append", audio: Buffer.alloc(CHUNK_BYTES).toString("base64") };
const COMMIT = { type: "input_audio_buffer.commit" };

async function connect(page: Page) {
  const connection = await page.evaluateHandle(() => {
    const socket = new WebSocket("wss://api.openai.com/v1/realtime?intent=transcription", [
      "realtime",
      "openai-insecure-api-key.ek_example",
    ]);
    const received: string[] = [];
    socket.addEventListener("message", ({ data }) => received.push(String(data)));
    socket.addEventListener("close", () => received.push("closed"));
    return { socket, received };
  });
  const received = () => connection.evaluate((opened) => opened.received.join("\n"));
  await expect.poll(received).toContain("session.created");
  return {
    received,
    send: (...events: object[]) =>
      connection.evaluate(({ socket }, messages) => messages.forEach((message) => socket.send(message)),
        events.map((event) => JSON.stringify(event))),
  };
}

test("the transcription double answers a commit with deltas and a final text, and counts the audio", async ({ page }) => {
  const realtime = await routeRealtime(page, ["So this block"]);
  await page.goto("/");
  const { send, received } = await connect(page);
  await send(APPEND, APPEND, COMMIT);

  await expect.poll(received).toMatch(/committed.*\n.*"delta":"So".*\n.*" this".*\n.*" block".*\n.*"transcript":"So this block"/);
  expect(realtime.seen).toEqual({ connections: 1, audioBytes: 2 * CHUNK_BYTES, commits: 1 });
});

test("the transcription double refuses to commit an empty buffer", async ({ page }) => {
  await routeRealtime(page, []);
  await page.goto("/");
  const { send, received } = await connect(page);
  await send(COMMIT);
  await expect.poll(received).toContain('"type":"error"');
});

test("the transcription double can complete phrases out of order", async ({ page }) => {
  const realtime = await routeRealtime(page, ["first", "second"]);
  await page.goto("/");
  const { send, received } = await connect(page);
  realtime.holdCompleted();
  await send(APPEND, COMMIT, APPEND, COMMIT);
  await expect.poll(() => realtime.seen.commits).toBe(2);
  expect(await received()).not.toContain('"transcript"');

  realtime.releaseNewestFirst();
  await expect.poll(received).toMatch(/"transcript":"second".*\n.*"transcript":"first"/);
});

test("the transcription double gives a phrase lost in a drop to the next connection", async ({ page }) => {
  const realtime = await routeRealtime(page, ["first"]);
  await page.goto("/");
  const dropped = await connect(page);
  realtime.holdCompleted();
  await dropped.send(APPEND, COMMIT);
  await expect.poll(() => realtime.seen.commits).toBe(1);
  await realtime.drop();
  await expect.poll(dropped.received).toContain("closed");

  const { send, received } = await connect(page);
  await send(APPEND, COMMIT);
  await expect.poll(received).toContain('"transcript":"first"');
  expect(realtime.seen.connections).toBe(2);
});
