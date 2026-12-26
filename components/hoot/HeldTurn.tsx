import MathMarkdown from "@/components/MathMarkdown";
import { Turn } from "@/components/chat/Turn";
import type { TurnDraft } from "@/lib/inputs/draft/turnDraft";
import type { FailureNotice } from "@/lib/inputs/failures";
import { toSpeech } from "@/lib/inputs/draft/speech";
import { SentWork } from "./SentWork";
import { TurnImages } from "./TurnImages";

/** A turn that is not in the chat: one that failed after another was begun, or a draft set aside for one. */
export type Held = { id: string; draft: TurnDraft; failure: FailureNotice | null };

type HeldTurnProps = { held: Held; busy: boolean; onEdit: () => void; onSendAgain: () => void; onDelete: () => void };

export function HeldTurn({ held: { draft, failure }, busy, onEdit, onSendAgain, onDelete }: HeldTurnProps) {
  const { text, attachments, sketch, boardEvents } = draft;
  return (
    <Turn speaker="student" label={failure === null ? "Unsent draft" : "Not sent"}>
      <SentWork work={{ sketch: sketch && sketch.display, speech: toSpeech(draft) }} />
      {sketch === null && boardEvents.length > 0 && <p className="t-small">Sketch, not attached</p>}
      {text.trim() !== "" && <MathMarkdown kind="plain">{text}</MathMarkdown>}
      <TurnImages attachments={attachments} />
      {failure !== null && <p className="t-small turn__failure" role="alert">{failure.text}</p>}
      <div className="turn__actions">
        <button type="button" className="link link--ui link--strong" onClick={onEdit}>{failure === null ? "Restore" : "Edit"}</button>
        {failure?.canResend && <button type="button" className="link link--ui" aria-disabled={busy} onClick={onSendAgain}>Send again</button>}
        <button type="button" className="link link--ui" onClick={onDelete}>Delete</button>
      </div>
    </Turn>
  );
}
