import { LoaderCircle, Mic, MicOff, Square } from "lucide-react";
import { isRecording } from "@/lib/voice/voiceState";
import type { VoiceController } from "./useVoice";
import { isMicrophoneWanted, type VoiceControls } from "./useVoiceControls";

type VoiceButtonProps = {
  voice: VoiceController;
  controls: VoiceControls;
  /** In the composer's row of controls, or on the board. */
  place: "composer" | "board";
  /** The mic cannot be switched on just now. It keeps its focus. */
  disabled?: boolean;
};

/** Red only while the microphone is live. A permission prompt that is answered at once shows no wait. */
function VoiceIcon({ state, shown }: Pick<VoiceController, "state" | "shown">) {
  if (isRecording(state)) return <Square size={16} aria-hidden="true" />;
  if (state.name === "connecting" || state.name === "finalising" || (state.name === "requesting" && shown === state)) {
    return <LoaderCircle size={16} aria-hidden="true" className="voice-busy" />;
  }
  const isBlocked = state.name === "failed" && state.failure === "blocked";
  return isBlocked ? <MicOff size={16} aria-hidden="true" /> : <Mic size={16} aria-hidden="true" />;
}

/** Talk, and the only Stop. */
export function VoiceButton({ voice: { state, shown }, controls: { micRef, press }, place, disabled }: VoiceButtonProps) {
  const wanted = isMicrophoneWanted(state);
  const label = wanted ? "Stop recording" : "Talk";
  const isBoard = place === "board";
  return (
    <button
      ref={micRef}
      type="button"
      className={isBoard ? "board-talk board-panel t-ui" : "composer__toggle"}
      data-recording={isRecording(state) || undefined}
      aria-label={label}
      aria-disabled={disabled || state.name === "finalising"}
      aria-keyshortcuts="Alt+M"
      title={`${label} (Alt+M)`}
      onClick={disabled ? undefined : press}
    >
      <VoiceIcon state={state} shown={shown} />
      <span className={isBoard ? "board-talk__label" : "composer__toggle-label"}>{wanted ? "Stop" : "Talk"}</span>
    </button>
  );
}
