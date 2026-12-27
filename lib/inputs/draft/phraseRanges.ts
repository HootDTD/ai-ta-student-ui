import type { PhraseRange } from "@/lib/inputs/contract";

export type TextEdit = { start: number; end: number; inserted: string };

const commonPrefix = (a: string, b: string, limit: number): number => {
  let length = 0;
  while (length < limit && a[length] === b[length]) length += 1;
  return length;
};

const commonSuffix = (a: string, b: string, limit: number): number => {
  let length = 0;
  while (length < limit && a[a.length - 1 - length] === b[b.length - 1 - length]) length += 1;
  return length;
};

export const findEdit = (before: string, after: string): TextEdit => {
  const shorter = Math.min(before.length, after.length);
  const start = commonPrefix(before, after, shorter);
  const suffix = commonSuffix(before, after, shorter - start);
  return { start, end: before.length - suffix, inserted: after.slice(start, after.length - suffix) };
};

export const shiftOf = ({ start, end, inserted }: TextEdit): number => inserted.length - (end - start);

export const continuesPhrase = ({ start, end, inserted }: TextEdit, phraseEnd: number): boolean =>
  start === phraseEnd && end === phraseEnd && /^\S/.test(inserted);

const moveStart = (start: number, edit: TextEdit): number => {
  if (edit.end <= start) return start + shiftOf(edit);
  return edit.start < start ? edit.start + edit.inserted.length : start;
};

const moveEnd = (end: number, edit: TextEdit): number => {
  if (edit.start >= end) return continuesPhrase(edit, end) ? end + shiftOf(edit) : end;
  return edit.end > end ? edit.start : end + shiftOf(edit);
};

export const applyEdit = (ranges: PhraseRange[], before: string, after: string): PhraseRange[] => {
  const edit = findEdit(before, after);
  return ranges
    .map((range) => ({ ...range, start: moveStart(range.start, edit), end: moveEnd(range.end, edit) }))
    .filter(({ start, end }) => after.slice(start, end).trim() !== "");
};

export const openGap = (ranges: PhraseRange[], at: number, length: number): PhraseRange[] =>
  ranges.flatMap((range) => {
    if (range.end <= at) return [range];
    const moved = { ...range, start: Math.max(range.start, at) + length, end: range.end + length };
    return range.start < at ? [{ ...range, end: at }, moved] : [moved];
  });
