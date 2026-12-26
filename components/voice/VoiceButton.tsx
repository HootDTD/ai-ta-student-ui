import { Mic, MicOff, Square } from "lucide-react";
import type { VoiceController } from "./useVoice";
import { isMicrophoneWanted, type VoiceControls } from "./useVoiceControls";

type VoiceButtonProps = {
  voice: VoiceController;
  controls: VoiceControls;
  /** In the composer's row of controls, or on the board. */
  place: "composer" | "board";
};

/** Talk, and the only Stop. */
export function VoiceButton({ voice: { state }, controls: { micRef, press }, place }: VoiceButtonProps) {
  const wanted = isMicrophoneWanted(state);
  const blocked = state.name === "failed" && state.failure === "blocked";
  const Icon = wanted ? Square : blocked ? MicOff : Mic;
  const label = wanted ? "Stop recording" : "Talk";
  const isBoard = place === "board";
  return (
    <button
      ref={micRef}
      type="button"
      className={isBoard ? "board-talk board-panel t-ui" : "composer__toggle"}
      data-recording={wanted || undefined}
      aria-label={label}
      aria-disabled={state.name === "finalising"}
      aria-keyshortcuts="Alt+M"
      title={`${label} (Alt+M)`}
      onClick={press}
    >
      <Icon size={16} aria-hidden="true" />
      <span className={isBoard ? "board-talk__label" : "composer__toggle-label"}>{wanted ? "Stop" : "Talk"}</span>
    </button>
  );
}
