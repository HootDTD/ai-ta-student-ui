import type { BoardDraft } from "./workDraft";

export type Attachment = { name: string; type: string; dataUrl: string; size: number };

/** A whole turn as it is written: what a failure gives back and what Edit, Restore and a correction send again. */
export type TurnDraft = BoardDraft & { text: string; attachments: Attachment[] };

export const isEmptyDraft = ({ text, attachments, boardEvents }: TurnDraft): boolean =>
  text.trim() === "" && attachments.length === 0 && boardEvents.length === 0;
