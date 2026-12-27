import { describe, expect, it } from "vitest";
import { appendToDraft, failedReadNotice, readNotice, readingToText, unsureLines } from "./readingText";

const line = (text: string, confidence: "high" | "low" = "high") => ({ text, confidence });

describe("readingToText", () => {
  it("puts each written line on its own line and the drawing last", () => {
    const reading = { lines: [line(" MRS = y/x "), line("x = 12.5")], diagram: ["a blue budget line", " a curve touching it "] };
    expect(readingToText(reading)).toBe("MRS = y/x\nx = 12.5\nDrawing: a blue budget line; a curve touching it");
  });

  it("leaves out empty lines and an empty drawing", () => {
    expect(readingToText({ lines: [line(""), line("y = 2x")], diagram: [" "] })).toBe("y = 2x");
  });

  it("is empty when nothing was read", () => {
    expect(readingToText({ lines: [], diagram: [] })).toBe("");
  });
});

describe("appendToDraft", () => {
  it("is the text alone in an empty box", () => {
    expect(appendToDraft("  \n", "x = 2")).toBe("x = 2");
  });

  it("goes on a new line after what was typed", () => {
    expect(appendToDraft("So the answer is \n", "x = 2")).toBe("So the answer is\nx = 2");
  });
});

describe("the notices", () => {
  it("counts the lines the reader was unsure of", () => {
    expect(unsureLines({ lines: [line("a", "low"), line("b"), line("c", "low")], diagram: [] })).toBe(2);
  });

  it.each([
    [0, "Your sketch is in the box as text. Check it before you send."],
    [1, "Your sketch is in the box as text. Hoot wasn't sure of one line, so check it before you send."],
    [3, "Your sketch is in the box as text. Hoot wasn't sure of 3 lines, so check it before you send."],
  ])("says to check the text when %i lines were unsure", (unsure, text) => {
    expect(readNotice(unsure)).toEqual({ text, tone: "neutral", retry: false });
  });

  it.each([
    ["failed", true],
    ["busy", true],
    ["unreadable", false],
    ["empty", false],
    ["too_many_shapes", false],
  ] as const)("offers another try after %s: %s", (problem, retry) => {
    expect(failedReadNotice(problem)).toMatchObject({ tone: "danger", retry });
  });
});
