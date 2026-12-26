import { AnimatePresence } from "framer-motion";
import { BoardDialog } from "@/components/whiteboard/BoardDialog";
import type { VoiceControls } from "./useVoiceControls";

/** Shown before the first permission prompt. Its text belongs to the notice version in `lib/voice/notice.ts`. */
export function VoiceConsent({ controls: { asking, accept, decline } }: { controls: VoiceControls }) {
  return (
    <AnimatePresence>
      {asking && (
        <BoardDialog label="Talk through your work" layout="card" onDismiss={decline} onScrimPress={decline}>
          <div className="voice-consent" onKeyDown={({ key }) => { if (key === "Escape") decline(); }}>
            <h2 className="t-h2">Talk through your work</h2>
            <p className="t-ui">
              Hoot turns your speech into text using OpenAI. Hoot does not keep the recording or use your voice to identify
              you. The transcript is saved with your question. OpenAI may keep a copy for up to 30 days for safety review, or
              longer if the law requires. Hoot&apos;s answer is saved with this chat. Please don&apos;t record other people.
            </p>
            <div className="voice-consent__actions">
              <button type="button" className="btn" onClick={accept}>Use voice</button>
              <button type="button" className="btn voice-consent__decline" onClick={decline}>Type instead</button>
            </div>
          </div>
        </BoardDialog>
      )}
    </AnimatePresence>
  );
}
