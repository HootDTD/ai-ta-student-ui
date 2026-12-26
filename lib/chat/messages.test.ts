import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { type ChatTurn, findStored, toMessages } from "./messages";

const fixture = (name: string) => JSON.parse(readFileSync(`tests/fixtures/contract/${name}`, "utf8"));
const turns: ChatTurn[] = fixture("chat.with-work.json").turns;
const [spoken, answer, sketched] = turns;
const SENT = fixture("ask.work-turn.json").work;

it("shows a stored work turn with its sketch and speech, and its reading with Hoot's answer", () => {
  const [asked, answered] = toMessages("chat-1", turns);
  expect(asked.work).toMatchObject({ sketch: { chatId: "chat-1", turnId: "0", width: 768, height: 512 }, speech: [{ id: "s1" }, { id: "s2" }], draft: null });
  expect(answered).toMatchObject({ content: answer.content, reading: { conflicts: ["You said the speed goes up and the pressure goes up."] } });
});

it("hides the text the server stores for a sketch without words", () => {
  expect(toMessages("chat-1", [sketched])[0].content).toBe("");
  expect(toMessages("chat-1", [{ ...sketched, work: undefined }])[0].content).toBe("[sketched question]");
});

it("shows the reading of a work turn that was never answered", () => {
  expect(toMessages("chat-1", [spoken])).toMatchObject([{ role: "user" }, { role: "assistant", content: "", reading: { diagram: ["A converging nozzle", expect.any(String)] } }]);
});

it("leaves a typed turn as it is", () => {
  const [typed, reply] = toMessages("chat-1", [{ turn_id: "0", role: "user", content: "Why?" }, answer]);
  expect([typed.content, typed.work, reply.reading]).toEqual(["Why?", undefined, undefined]);
});

const question = spoken.content;

it("finds a turn whose stream was cut, with the answer if there is one (S-5)", () => {
  expect(findStored([spoken], question, SENT)).toMatchObject({ reading: { summary: expect.any(String) }, answer: null });
  expect(findStored([spoken, answer], question, SENT)?.answer).toBe(answer);
  expect(findStored([sketched], "", { ...SENT, speech: [] })).not.toBeNull();
});

it("does not take another turn for it", () => {
  const typed: ChatTurn = { turn_id: "9", role: "user", content: question };
  expect(findStored([], question, SENT)).toBeNull();
  expect(findStored([spoken, answer, typed], question, SENT)).toBeNull();
  expect(findStored([spoken], "Another question", SENT)).toBeNull();
  expect(findStored([spoken], question, { ...SENT, ink: SENT.ink.slice(1) })).toBeNull();
  expect(findStored([spoken], question, { ...SENT, confirmed_reading: { lines: ["$p_2 < p_1$"], diagram: [] } })).toBeNull();
});
