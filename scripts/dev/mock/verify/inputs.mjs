// Work turns, stored drawings, speech and Live. Speech, Live and the sketch image are checked on the mock itself:
// the app has no proxy for them yet.

import { readFileSync } from "node:fs";

const contract = (name) => JSON.parse(readFileSync(new URL(`../../../../tests/fixtures/contract/${name}`, import.meta.url), "utf8"));

export async function verifyInputs({ mock, api, token, ok, json, sse }) {
  console.log(`\n== whiteboard, speech and Live at ${api}`);
  const headers = { Authorization: `Bearer ${token}`, "Content-Type": "application/json" };
  const set = (query) => fetch(`${mock}/__mock/set?${query}`);
  const post = (url, body) => json(url, { method: "POST", headers, body: JSON.stringify(body) });
  const sketchOf = (chatId, turnId) => fetch(`${mock}/chats/${chatId}/turns/${turnId}/sketch`, { headers });

  await fetch(`${mock}/__mock/reset`, { method: "POST" });
  await set("speed=0");

  const sent = contract("ask.work-turn.json");
  const ask = async (chat_id, question = sent.question) => {
    const stream = await sse(`${api}/ask/stream`, { method: "POST", headers, body: JSON.stringify({ ...sent, chat_id, question }) });
    const chat = await json(`${api}/chats/${chat_id}`, { headers });
    const events = stream.frames.map(({ event, data }) => (event === "status" ? data.stage : event));
    return { events: [...new Set(events)].join(","), last: stream.frames.at(-1), stream, chat };
  };

  const answered = await ask("w-answered");
  ok(answered.events === "understanding,interpretation,retrieving,analyzing,reasoning,token,formatting,answer", "work turn sequence", answered.events);
  const [first] = answered.chat.body.turns;
  ok(first.work.speech.length === 2 && first.work.sketch.width === sent.work.sketch.width && !JSON.stringify(first).includes("data:"), "work stored with the turn, image left out");
  const png = await sketchOf("w-answered", first.turn_id);
  const bytes = Buffer.from(await png.arrayBuffer()).toString("base64");
  ok(png.headers.get("content-type") === "image/png" && sent.work.sketch.data_url.endsWith(bytes), "sketch image is the one sent");
  ok((await sketchOf("w-answered", "other")).status === 404, "sketch image 404");

  const wordless = await ask("w-wordless", "");
  ok(wordless.chat.body.turns[0].content === "[sketched question]", "work turn with no text");
  const unreadable = await ask("w-unreadable", "/unreadable");
  ok(unreadable.events === "understanding,error" && unreadable.last.data.code === "sketch_unreadable" && unreadable.chat.status === 404, "/unreadable stores nothing");
  const noReading = await ask("w-noreading", "/noreading");
  ok(!noReading.events.includes("interpretation") && noReading.last.event === "answer", "/noreading");
  const unsaved = await ask("w-unsaved", "/unsaved");
  ok(unsaved.stream.frames.find((f) => f.event === "interpretation").data.saved === false && !unsaved.chat.body.turns[0].work, "/unsaved");
  const dropped = await ask("w-dropped", "/dropped");
  ok(dropped.events === "understanding" && dropped.chat.body.turns.length === 1, "/dropped stores the turn, then cuts the stream");
  const failed = await ask("w-failed", "/err");
  ok(failed.last.data.code === "pipeline_failed" && failed.last.data.message === failed.chat.body.turns[1].content, "/err on a work turn");

  const seeded = (await json(`${api}/chats/chat-with-work`, { headers })).body.turns.filter((t) => t.work);
  ok(seeded.length === 2 && (await sketchOf("chat-with-work", seeded[1].turn_id)).status === 200, "seeded chat with work");

  const speechToken = (body = contract("speech.token-request.json")) => post(`${mock}/speech/token`, body);
  const available = async () => (await json(`${mock}/speech/status`, { headers })).body.available;
  const minted = await speechToken();
  ok((await available()) && minted.status === 200 && minted.body.token.startsWith("ek_"), "speech on");
  ok((await speechToken({ search_space_id: 102 })).body.detail === "notice_required", "speech token without the notice");
  ok((await speechToken({ notice: "voice-2", search_space_id: 9999 })).status === 403, "speech token for another course");
  for (const [mode, status, offered] of [["off", 503, false], ["503", 503, true], ["429", 429, true]]) {
    await set(`speech=${mode}`);
    ok((await available()) === offered && (await speechToken()).status === status, `speech=${mode}`);
  }

  const observe = async (changes) => {
    const body = { ...contract("live.board-request.json"), impasse: false, ...changes };
    return (await sse(`${mock}/live/observe`, { method: "POST", headers, body: JSON.stringify(body) })).frames[0];
  };
  ok((await observe({ asked: true })).data.kind === "hint", "Live hint when asked");
  ok((await observe({ recent_reactions: [] })).data.kind === "acknowledge", "Live acknowledgement");
  ok((await observe({ recent_reactions: ["Seen."] })).event === "quiet", "Live quiet");

  await fetch(`${mock}/__mock/reset`, { method: "POST" });
}
