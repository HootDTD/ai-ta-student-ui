import { AnimatePresence } from "framer-motion";
import { BoardConsent } from "@/components/whiteboard/BoardConsent";
import type { VoiceControls } from "./useVoiceControls";

/** Shown before the first permission prompt. Its text belongs to the notice version in `lib/voice/notice.ts`. */
export function VoiceConsent({ controls: { asking, accept, decline } }: { controls: VoiceControls }) {
  return (
    <AnimatePresence>
      {asking && (
        <BoardConsent
          title="Talk through your work"
          accept={{ label: "Use voice", onPress: accept }}
          decline={{ label: "Type instead", onPress: decline }}
        >
          Hoot turns your speech into text using OpenAI. Hoot does not keep the recording or use your voice to identify
          you. The transcript is saved with your question. OpenAI may keep a copy for up to 30 days for safety review, or
          longer if the law requires. Hoot&apos;s answer is saved with this chat. Please don&apos;t record other people.
        </BoardConsent>
      )}
    </AnimatePresence>
  );
}
