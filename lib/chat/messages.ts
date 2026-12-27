import type { CitationMeta } from "@/components/CitationChip";
import { chatWorkSchema, SKETCHED_QUESTION } from "@/lib/inputs/contract";
import type { Reading, Render, SpeechItem, Work } from "@/lib/inputs/contract";
import type { Attachment, TurnDraft } from "@/lib/inputs/draft/turnDraft";

/** A sketch kept by the server. Its picture is fetched when the turn is shown. */
export type StoredSketch = { chatId: string; turnId: string; width: number; height: number };

export type SentWork = {
  sketch: Render | StoredSketch | null;
  speech: SpeechItem[];
  /** The turn as it was written. Only the tab that sent it has the drawing, so a loaded turn has none. */
  draft: TurnDraft | null;
};

export type Message = {
  /** Client-only stable id for row keys and enter animations (never sent to the backend). */
  id: string;
  role: "user" | "assistant";
  content: string;
  attachments?: Attachment[];
  created_at: string;
  citations?: CitationMeta[];
  /** On a student's turn: what was drawn and said. */
  work?: SentWork;
  /** On Hoot's turn: what it read in the work above it. */
  reading?: Reading;
  /** On Hoot's turn: the work above it was answered but could not be stored. */
  unsaved?: boolean;
};

export type ChatTurn = {
  turn_id: string;
  role: string;
  content: string;
  created_at?: string;
  attachments?: Attachment[];
  citations?: CitationMeta[];
  work?: unknown;
};

export function newMessageId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") return crypto.randomUUID();
  return `m-${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
}

const workOf = (turn: ChatTurn | undefined) => (turn?.work === undefined ? null : chatWorkSchema.parse(turn.work));

/** The turns of `GET /api/chats/{chat_id}` as the transcript shows them. */
export const toMessages = (chatId: string, turns: ChatTurn[]): Message[] =>
  turns.flatMap((turn, index) => {
    const message: Message = {
      id: newMessageId(),
      role: turn.role as Message["role"],
      content: turn.content || "",
      created_at: turn.created_at || "",
      attachments: turn.attachments,
      citations: Array.isArray(turn.citations) ? turn.citations : [],
    };
    if (message.role === "assistant") return [{ ...message, reading: workOf(turns[index - 1])?.reading }];
    const work = workOf(turn);
    if (work === null) return [message];
    const { speech, sketch, reading } = work;
    const sent: Message = {
      ...message,
      content: message.content === SKETCHED_QUESTION ? "" : message.content,
      work: { speech, sketch: sketch && { chatId, turnId: turn.turn_id, ...sketch }, draft: null },
    };
    const isAnswered = turns[index + 1]?.role === "assistant";
    return isAnswered ? [sent] : [sent, { id: newMessageId(), role: "assistant", content: "", created_at: message.created_at, reading }];
  });

const sameAs = (one: unknown, other: unknown) => JSON.stringify(one) === JSON.stringify(other);

/** Finds a turn whose stream was cut (S-5): what the chat holds for it, or null when the server never stored it. */
export const findStored = (turns: ChatTurn[], question: string, sent: Work): { reading: Reading; answer: ChatTurn | null } | null => {
  const index = turns.findLastIndex(({ role }) => role === "user");
  const stored = workOf(turns[index]);
  if (stored === null || turns[index].content !== (question || SKETCHED_QUESTION)) return null;
  const { speech, ink, reading } = stored;
  const confirmed = sent.confirmed_reading;
  const isSameWork = sameAs(speech, sent.speech) && sameAs(ink, sent.ink);
  const isSameReading = confirmed === null || sameAs(reading.lines.map(({ text }) => text), confirmed.lines);
  return isSameWork && isSameReading ? { reading, answer: turns[index + 1] ?? null } : null;
};
