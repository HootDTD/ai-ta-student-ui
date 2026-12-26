import { AnimatePresence } from "framer-motion";
import { Notice } from "@/components/ui/Notice";
import type { VoiceController } from "./useVoice";
import type { VoiceControls } from "./useVoiceControls";
import { voiceAlert } from "./voiceAlert";

type VoiceNoticeProps = { voice: VoiceController; controls: VoiceControls; onSend: () => void; onEdit: () => void };

/** The error of the microphone, above the composer. */
export function VoiceNotice({ voice, controls, onSend, onEdit }: VoiceNoticeProps) {
  const alert = voiceAlert(voice.state);
  return (
    <AnimatePresence initial={false}>
      {alert && (
        <Notice key={alert.text} tone="danger" role="alert">
          <p>
            {alert.text}
            {alert.retry && <> <button type="button" className="link link--ui link--strong" onClick={controls.pressAndFocusMic}>{alert.retry}</button></>}
          </p>
          {alert.wordsMissing && (
            <p className="voice-notice__actions">
              <button type="button" className="link link--ui link--strong" onClick={onSend}>Send</button>
              <button type="button" className="link link--ui" onClick={onEdit}>Edit</button>
            </p>
          )}
        </Notice>
      )}
    </AnimatePresence>
  );
}
