import { z } from "zod";
import { boardEventSchema, phraseRangeSchema, segmentSchema } from "@/lib/inputs/contract";

const STORAGE_KEY = "hoot_work_draft_v1";
const WRITE_INTERVAL_MS = 1_000;

const storedDraftSchema = z.object({
  text: z.string(),
  phrases: z.array(phraseRangeSchema),
  segments: z.array(segmentSchema),
  boardEvents: z.array(boardEventSchema),
});

export type StoredDraft = z.infer<typeof storedDraftSchema>;

const parseJson = (text: string): unknown => {
  try {
    return JSON.parse(text);
  } catch (error) {
    if (error instanceof SyntaxError) return null;
    throw error;
  }
};

export const readDraft = (storage: Storage): StoredDraft | null => {
  const stored = storage.getItem(STORAGE_KEY);
  if (stored === null) return null;
  const parsed = storedDraftSchema.safeParse(parseJson(stored));
  return parsed.success ? parsed.data : null;
};

const fitsInStorage = (storage: Storage, draft: StoredDraft): boolean => {
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(draft));
    return true;
  } catch (error) {
    if (error instanceof DOMException) return false;
    throw error;
  }
};

/** Stores what `read` returns, at most once a second after `schedule`, and at once on `flush`. */
export const createDraftWriter = (storage: Storage, read: () => StoredDraft, onFullChange: (full: boolean) => void) => {
  let timer: ReturnType<typeof setTimeout> | null = null;
  let full = false;

  const setFull = (next: boolean) => {
    if (next === full) return;
    full = next;
    onFullChange(next);
  };

  const flush = () => {
    if (timer !== null) clearTimeout(timer);
    timer = null;
    const draft = read();
    if (draft.boardEvents.length === 0 && draft.segments.length === 0) {
      storage.removeItem(STORAGE_KEY);
      setFull(false);
    } else if (!full) {
      setFull(!fitsInStorage(storage, draft));
    }
  };

  const schedule = () => {
    timer ??= setTimeout(flush, WRITE_INTERVAL_MS);
  };

  return { schedule, flush };
};
