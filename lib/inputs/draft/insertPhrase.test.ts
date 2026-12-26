import { expect, it } from "vitest";
import { insertPhrase } from "./insertPhrase";

it.each([
  ["into an empty field", "|", "Water enters", "[Water enters]"],
  ["after a word", "Look|", "water enters", "Look [water enters]"],
  ["after a space", "Look |", "water enters", "Look [water enters]"],
  ["after a new line", "Look\n|", "water enters", "Look\n[water enters]"],
  ["before a word", "|then", "water enters", "[water enters] then"],
  ["between words", "Look| then", " water enters ", "Look [water enters] then"],
  ["before punctuation", "Look|, then", "water enters.", "Look [water enters], then"],
  ["after punctuation", "Look. |Then", ", water enters", "Look. [water enters] Then"],
  ["starting with punctuation", "Look|", ", water enters", "Look[, water enters]"],
])("places a phrase %s (V-11)", (_, marked, phrase, expected) => {
  const inserted = insertPhrase(marked.replace("|", ""), marked.indexOf("|"), phrase);
  if (inserted === null) throw new Error("nothing was inserted");
  const { text, start, end } = inserted;

  expect(`${text.slice(0, start)}[${text.slice(start, end)}]${text.slice(end)}`).toBe(expected);
});

it("inserts nothing for a phrase without words", () => {
  expect(insertPhrase("Look", 4, "  ")).toBeNull();
  expect(insertPhrase("Look.", 5, ".")).toBeNull();
});
