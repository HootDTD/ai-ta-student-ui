import type { SentWork as Sent, StoredSketch as Stored } from "@/lib/chat/messages";
import { spokenDuration } from "@/lib/inputs/spokenDuration";
import { SentSketch } from "./SentSketch";
import { useStoredSketch } from "./useStoredSketch";

function StoredSketch({ stored }: { stored: Stored }) {
  const { blob, failed, retry } = useStoredSketch(stored);
  if (!failed) return <SentSketch blob={blob} width={stored.width} height={stored.height} stored />;
  return (
    <p className="t-small" role="status">
      Your sketch couldn&apos;t be loaded. <button type="button" className="link link--ui link--strong" onClick={() => void retry()}>Try again</button>
    </p>
  );
}

/** What a student drew and how long they spoke, above the text of their turn. */
export function SentWork({ work: { sketch, speech } }: { work: Pick<Sent, "sketch" | "speech"> }) {
  return (
    <>
      {sketch && ("blob" in sketch ? <SentSketch {...sketch} /> : <StoredSketch stored={sketch} />)}
      {speech.length > 0 && <p className="t-label sent-work__spoken"><span className="sr-only">Spoken for </span>{spokenDuration(speech)}<span aria-hidden="true"> spoken</span></p>}
    </>
  );
}
