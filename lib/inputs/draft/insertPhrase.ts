type InsertedPhrase = { text: string; start: number; end: number };

const STARTS_WITH_PUNCTUATION = /^[.,;:!?]/;
const ENDS_WITH_PUNCTUATION = /[.,;:!?]$/;

const withoutDoubledPunctuation = (phrase: string, before: string, after: string): string => {
  const words = ENDS_WITH_PUNCTUATION.test(before.trimEnd()) ? phrase.replace(/^[\s.,;:!?]+/, "") : phrase;
  return STARTS_WITH_PUNCTUATION.test(after) ? words.replace(/[\s.,;:!?]+$/, "") : words;
};

export const insertPhrase = (text: string, at: number, phrase: string): InsertedPhrase | null => {
  const before = text.slice(0, at);
  const after = text.slice(at);
  const words = withoutDoubledPunctuation(phrase.trim(), before, after);
  if (words === "") return null;
  const lead = /\S$/.test(before) && !STARTS_WITH_PUNCTUATION.test(words) ? " " : "";
  const trail = /^[^\s.,;:!?]/.test(after) ? " " : "";
  const start = at + lead.length;
  return { text: `${before}${lead}${words}${trail}${after}`, start, end: start + words.length };
};
