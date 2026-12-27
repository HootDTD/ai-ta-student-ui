import type { Reading } from "@/lib/inputs/contract";

type ReadWork = Pick<Reading, "lines" | "diagram">;

/** A reading as the student would have typed it: one line per written line, then the drawing in words. */
export const readingToText = ({ lines, diagram }: ReadWork): string => {
  const written = lines.map(({ text }) => text.trim()).filter((line) => line !== "");
  const drawn = diagram.map((part) => part.trim()).filter((part) => part !== "");
  return [...written, ...(drawn.length > 0 ? [`Drawing: ${drawn.join("; ")}`] : [])].join("\n");
};

/** How many written lines the reader was unsure of. */
export const unsureLines = ({ lines }: ReadWork): number => lines.filter(({ confidence }) => confidence === "low").length;

/** `draft` with `text` added on a line of its own, after what is already there. */
export const appendToDraft = (draft: string, text: string): string => {
  const kept = draft.trimEnd();
  return kept === "" ? text : `${kept}\n${text}`;
};

export type ReadNotice = { text: string; tone: "neutral" | "danger"; retry: boolean };

/** What the student is told once a sketch was read into the box. */
export const readNotice = (unsure: number): ReadNotice => ({
  text:
    unsure === 0
      ? "Your sketch is in the box as text. Check it before you send."
      : `Your sketch is in the box as text. Hoot wasn't sure of ${unsure === 1 ? "one line" : `${unsure} lines`}, so check it before you send.`,
  tone: "neutral",
  retry: false,
});

const FAILURES: Record<"unreadable" | "busy" | "failed" | "too_many_shapes" | "empty", ReadNotice> = {
  unreadable: { text: "Hoot couldn't read this sketch. Write it larger or clearer, or type it instead.", tone: "danger", retry: false },
  empty: { text: "Hoot found nothing to read in this sketch. Add to it, or type instead.", tone: "danger", retry: false },
  busy: { text: "You've had a lot of sketches read in the last few minutes. Wait a little, or type it instead.", tone: "danger", retry: true },
  failed: { text: "Your sketch couldn't be read just now. It is still here.", tone: "danger", retry: true },
  too_many_shapes: { text: "This sketch has too many strokes to read. Erase some, or type it instead.", tone: "danger", retry: false },
};

export type ReadProblem = keyof typeof FAILURES;

/** What the student is told about a sketch that was not read. Never the server's own text. */
export const failedReadNotice = (problem: ReadProblem): ReadNotice => FAILURES[problem];
