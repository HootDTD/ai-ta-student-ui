import { describe, expect, it } from "vitest";
import { applyEdit, openGap } from "./phraseRanges";

const before = "Look: water enters here, then narrows";
const enters = { segmentId: "s1", start: 6, end: 23 };
const narrows = { segmentId: "s2", start: 25, end: 37 };

const wordsAfter = (after: string) =>
  applyEdit([enters, narrows], before, after).map(({ segmentId, start, end }) => [segmentId, after.slice(start, end)]);

describe("applyEdit (V-13)", () => {
  it.each([
    ["insert before", "Please look: water enters here, then narrows", "water enters here", "then narrows"],
    ["insert inside", "Look: water slowly enters here, then narrows", "water slowly enters here", "then narrows"],
    ["insert touching the start", "Look: so water enters here, then narrows", "water enters here", "then narrows"],
    ["insert between phrases", "Look: water enters here and, then narrows", "water enters here", "then narrows"],
    ["insert after the last phrase", `${before} a lot`, "water enters here", "then narrows"],
    ["correct the first word", "Look: air enters here, then narrows", "air enters here", "then narrows"],
    ["delete inside", "Look: water here, then narrows", "water here", "then narrows"],
    ["delete across the start", "Lo enters here, then narrows", " enters here", "then narrows"],
    ["delete across the end", "Look: water enters then narrows", "water enters ", "then narrows"],
    ["delete across both phrases", "Look: water narrows", "water ", "narrows"],
    ["replace all the words", "Look: fluid, then narrows", "fluid", "then narrows"],
  ])("%s", (_, after, first, second) => {
    expect(wordsAfter(after)).toEqual([["s1", first], ["s2", second]]);
  });

  it("drops a phrase that was deleted whole", () => {
    expect(wordsAfter("Look: , then narrows")).toEqual([["s2", "then narrows"]]);
    expect(wordsAfter("")).toEqual([]);
  });

  it("drops a phrase replaced along with the text around it", () => {
    expect(wordsAfter("Look at this; then narrows")).toEqual([["s2", "then narrows"]]);
  });

  it("keeps a last word that is deleted and typed again", () => {
    const typed = ["so this block", "so this ", "so this b", "so this bo", "so this box", "so this box ", "so this box is"];
    const ranges = typed.slice(1).reduce(
      ({ previous, phrases }, text) => ({ previous: text, phrases: applyEdit(phrases, previous, text) }),
      { previous: "so this block", phrases: [{ segmentId: "s1", start: 0, end: 13 }] },
    ).phrases;

    expect(ranges).toEqual([{ segmentId: "s1", start: 0, end: 11 }]);
  });
});

it("splits a phrase around text placed inside it", () => {
  expect(openGap([enters, narrows], 12, 4)).toEqual([
    { segmentId: "s1", start: 6, end: 12 },
    { segmentId: "s1", start: 16, end: 27 },
    { segmentId: "s2", start: 29, end: 41 },
  ]);
});
