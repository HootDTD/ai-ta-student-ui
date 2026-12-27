import { Fold } from "@/components/ui/Fold";
import { isSessionOpen } from "@/lib/voice/voiceState";
import type { VoiceController } from "./useVoice";
import type { VoiceControls } from "./useVoiceControls";
import { hasVoiceBar, VoiceBar, VoiceStatus } from "./VoiceBar";
import { useInterim, VoiceWords } from "./VoiceWords";

type VoiceHeaderProps = { voice: VoiceController; controls: VoiceControls; spoken: string };

/** The voice bar and the two-line caption, inside the top of the composer. */
export function VoiceHeader({ voice, controls, spoken }: VoiceHeaderProps) {
  const interim = useInterim(voice);
  const hasCaption = isSessionOpen(voice.shown) && (voice.shown.name !== "paused" || interim !== "");
  return (
    <div className="voice">
      <VoiceStatus voice={voice} />
      <Fold open={hasVoiceBar(voice)}><VoiceBar voice={voice} controls={controls} /></Fold>
      <Fold open={hasCaption}>
        <div className="voice-caption"><p><VoiceWords voice={voice} spoken={spoken} reminder /></p></div>
      </Fold>
    </div>
  );
}
