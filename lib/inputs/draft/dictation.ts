import type { PhraseRange, Segment, SpeechItem } from "@/lib/inputs/contract";
import { insertPhrase } from "./insertPhrase";
import { applyEdit, continuesPhrase, findEdit, openGap, shiftOf, type TextEdit } from "./phraseRanges";

/** The text of a draft and which parts of it were spoken when. */
export type SpokenText = { text: string; phrases: PhraseRange[]; segments: Segment[] };

type BeforePhrase = SpokenText & { insertAt: number | null };

export type DraftState = {
  draft: SpokenText;
  insertAt: number | null;
  composing: boolean;
  held: SpeechItem[];
  beforeLastPhrase: BeforePhrase | null;
};

export const stateOf = (draft: SpokenText): DraftState => ({
  draft,
  insertAt: null,
  composing: false,
  held: [],
  beforeLastPhrase: null,
});

const moveInsertionPoint = (point: number, edit: TextEdit, phrases: PhraseRange[]): number | null => {
  if (edit.start >= point) {
    const phraseGrows = continuesPhrase(edit, point) && phrases.some(({ end }) => end === point);
    return phraseGrows ? point + shiftOf(edit) : point;
  }
  return edit.end <= point ? point + shiftOf(edit) : null;
};

export const editText = (state: DraftState, text: string): DraftState => {
  const { draft, insertAt } = state;
  if (text === draft.text) return state;
  const phrases = applyEdit(draft.phrases, draft.text, text);
  const segments = draft.segments.filter(({ id }) => phrases.some(({ segmentId }) => segmentId === id));
  return {
    ...state,
    draft: { text, phrases, segments },
    insertAt: insertAt === null ? null : moveInsertionPoint(insertAt, findEdit(draft.text, text), draft.phrases),
    beforeLastPhrase: null,
  };
};

export const startSpeech = (state: DraftState, caret: number | null): DraftState => ({
  ...state,
  insertAt: caret,
  beforeLastPhrase: null,
});

const placePhrase = (state: DraftState, { id, t0, t1, text: words }: SpeechItem): DraftState => {
  const { draft, insertAt } = state;
  const { text, phrases, segments } = draft;
  const at = insertAt ?? text.length;
  const inserted = insertPhrase(text, at, words);
  if (inserted === null) return state;
  const { start, end } = inserted;
  return {
    ...state,
    draft: {
      text: inserted.text,
      phrases: [...openGap(phrases, at, inserted.text.length - text.length), { segmentId: id, start, end }],
      segments: [...segments, { id, t0, t1 }],
    },
    insertAt: end,
    beforeLastPhrase: { text, phrases, segments, insertAt },
  };
};

export const addPhrase = (state: DraftState, phrase: SpeechItem): DraftState =>
  state.composing ? { ...state, held: [...state.held, phrase] } : placePhrase(state, phrase);

export const startComposition = (state: DraftState): DraftState => ({ ...state, composing: true });

export const endComposition = (state: DraftState): DraftState =>
  state.held.reduce(placePhrase, { ...state, composing: false, held: [] });

export const undoLastPhrase = (state: DraftState): DraftState => {
  if (state.beforeLastPhrase === null) return state;
  const { insertAt, ...draft } = state.beforeLastPhrase;
  return { ...state, draft, insertAt, beforeLastPhrase: null };
};

export const moveCaret = (caret: number, before: DraftState, after: DraftState): number => {
  const growth = after.draft.text.length - before.draft.text.length;
  const { draft, insertAt } = growth < 0 ? after : before;
  const at = insertAt ?? draft.text.length;
  return caret < at ? caret : Math.max(at, caret + growth);
};
