import { describe, expect, it } from "vitest";
import type { SpeechItem } from "@/lib/inputs/contract";
import * as dictation from "./dictation";

const phrase = (id: string, text: string): SpeechItem => ({ id, t0: 1_000, t1: 2_000, text });
const enters = phrase("s1", "water enters");
const speedsUp = phrase("s2", "it speeds up");

const listening = (text: string, caret: number) =>
  dictation.startSpeech(dictation.stateOf({ text, phrases: [], segments: [] }), caret);

const phrasesIn = ({ draft }: dictation.DraftState) =>
  draft.phrases.map(({ segmentId, start, end }) => [segmentId, draft.text.slice(start, end)]);

describe("where a phrase goes (V-11)", () => {
  it("puts phrases of one session after each other at the caret the mic was started with", () => {
    const state = [enters, speedsUp].reduce(dictation.addPhrase, listening("First. Last.", 6));

    expect(state.draft.text).toBe("First. water enters it speeds up Last.");
    expect(phrasesIn(state)).toEqual([["s1", "water enters"], ["s2", "it speeds up"]]);
    expect(state.draft.segments).toEqual([
      { id: "s1", t0: 1_000, t1: 2_000 },
      { id: "s2", t0: 1_000, t1: 2_000 },
    ]);
  });

  it("follows the position while text is typed before and after it", () => {
    const typedAround = dictation.editText(dictation.editText(listening("A B", 1), "A B C"), "My A B C");

    expect(dictation.addPhrase(typedAround, enters).draft.text).toBe("My A water enters B C");
  });

  it("goes after a phrase whose end was corrected", () => {
    const corrected = dictation.editText(dictation.addPhrase(listening("", 0), enters), "water enters!");

    expect(dictation.addPhrase(corrected, speedsUp).draft.text).toBe("water enters! it speeds up");
  });

  it("appends when the position was deleted, and stays there for the next phrase", () => {
    const deleted = dictation.editText(listening("one two three", 7), "one ee");
    const state = [enters, speedsUp].reduce(dictation.addPhrase, deleted);

    expect(state.draft.text).toBe("one ee water enters it speeds up");
  });

  it("keeps both phrases apart when one is spoken into the middle of another", () => {
    const first = dictation.addPhrase(listening("", 0), enters);
    const state = dictation.addPhrase(dictation.startSpeech(first, 5), speedsUp);

    expect(phrasesIn(state)).toEqual([["s1", "water"], ["s1", " enters"], ["s2", "it speeds up"]]);
  });
});

it("forgets the segment of a deleted phrase (V-13)", () => {
  const spoken = [enters, speedsUp].reduce(dictation.addPhrase, listening("", 0));
  const { draft } = dictation.editText(spoken, "it speeds up");

  expect(draft.segments.map(({ id }) => id)).toEqual(["s2"]);
});

describe("composition and undo (V-19)", () => {
  it("holds phrases while composing and inserts them when it ends", () => {
    const composing = dictation.editText(dictation.startComposition(listening("", 0)), "に");
    const held = [enters, speedsUp].reduce(dictation.addPhrase, composing);
    expect(held.draft.text).toBe("に");

    expect(dictation.endComposition(held).draft.text).toBe("water enters it speeds up に");
  });

  it("removes only the last phrase, in one step", () => {
    const first = dictation.addPhrase(listening("Look then", 4), enters);
    const undone = dictation.undoLastPhrase(dictation.addPhrase(first, speedsUp));

    expect(undone.draft).toEqual(first.draft);
    expect(dictation.undoLastPhrase(undone)).toBe(undone);
    expect(dictation.addPhrase(undone, speedsUp).draft.text).toBe("Look water enters it speeds up then");
  });

  it("leaves undo to the browser once the student has typed", () => {
    const typed = dictation.editText(dictation.addPhrase(listening("", 0), enters), "water enters x");

    expect(dictation.undoLastPhrase(typed)).toBe(typed);
  });
});

describe("the caret", () => {
  const before = listening("Look then", 4);
  const after = dictation.addPhrase(before, enters);

  it.each([
    ["before the phrase", 2, 2],
    ["where the phrase goes", 4, 17],
    ["after the phrase", 9, 22],
  ])("%s keeps its place in the text through insertion and undo", (_, caret, moved) => {
    expect(dictation.moveCaret(caret, before, after)).toBe(moved);
    expect(dictation.moveCaret(moved, after, dictation.undoLastPhrase(after))).toBe(caret);
  });
});
