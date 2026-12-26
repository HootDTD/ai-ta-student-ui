import type { Page, WebSocketRoute } from "@playwright/test";
import { z } from "zod";

type Phrase = { itemId: string; transcript: string };

const TRANSCRIPTION = "conversation.item.input_audio_transcription";

const clientEventSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("input_audio_buffer.append"), audio: z.base64() }),
  z.object({ type: z.literal("input_audio_buffer.commit") }),
]);

export async function routeRealtime(page: Page, transcripts: string[]) {
  const seen = { connections: 0, audioBytes: 0, commits: 0 };
  const waiting = [...transcripts];
  let held: Phrase[] | null = null;
  let current: WebSocketRoute | null = null;
  let uncommittedBytes = 0;

  const send = (event: object) => {
    if (current === null) throw new Error("No transcription connection is open");
    current.send(JSON.stringify(event));
  };

  const complete = ({ itemId, transcript }: Phrase) =>
    send({ type: `${TRANSCRIPTION}.completed`, item_id: itemId, transcript });

  const commit = () => {
    if (uncommittedBytes === 0) return send({ type: "error", error: { type: "invalid_request_error" } });
    uncommittedBytes = 0;
    seen.commits += 1;
    const phrase = { itemId: `item_${seen.commits}`, transcript: waiting.shift() ?? "" };
    send({ type: "input_audio_buffer.committed", item_id: phrase.itemId });
    for (const delta of phrase.transcript.match(/\s*\S+/g) ?? []) {
      send({ type: `${TRANSCRIPTION}.delta`, item_id: phrase.itemId, delta });
    }
    if (held === null) complete(phrase);
    else held.push(phrase);
  };

  await page.routeWebSocket("wss://api.openai.com/v1/realtime**", (route) => {
    current = route;
    uncommittedBytes = 0;
    seen.connections += 1;
    route.onMessage((message) => {
      const event = clientEventSchema.parse(JSON.parse(message.toString()));
      if (event.type === "input_audio_buffer.commit") return commit();
      const bytes = Buffer.from(event.audio, "base64").length;
      uncommittedBytes += bytes;
      seen.audioBytes += bytes;
    });
    send({ type: "session.created" });
  });

  return {
    seen,
    holdCompleted: () => {
      held = [];
    },
    releaseNewestFirst: () => {
      held?.reverse().forEach(complete);
      held = null;
    },
    drop: async () => {
      waiting.unshift(...(held ?? []).map(({ transcript }) => transcript));
      held = null;
      await current?.close();
    },
  };
}
