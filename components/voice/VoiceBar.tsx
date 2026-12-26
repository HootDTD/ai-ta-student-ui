import { Ellipsis, Pause, Play } from "lucide-react";
import { useSyncExternalStore } from "react";
import { Popover } from "@/components/ui/Popover";
import { formatDuration, statusText } from "@/lib/voice/messages";
import type { VoiceState } from "@/lib/voice/voiceState";
import { useLevelMeter } from "./useLevelMeter";
import type { VoiceController } from "./useVoice";
import type { VoiceControls } from "./useVoiceControls";

type VoiceProps = { voice: VoiceController; controls: VoiceControls };

const isLive = ({ name }: VoiceState): boolean => name === "listening" || name === "reconnecting";

export const hasVoiceBar = ({ shown }: VoiceController): boolean => statusText(shown) !== "";

/** Mounted for as long as speech is offered, or screen readers miss the first status. */
export function VoiceStatus({ voice }: { voice: VoiceController }) {
  return <p role="status" className="sr-only">{statusText(voice.shown)}</p>;
}

function MeterAndTimer({ voice: { state, level, progress } }: { voice: VoiceController }) {
  const live = isLive(state);
  const meterRef = useLevelMeter(level, live);
  const readSeconds = () => progress.read().seconds;
  const seconds = useSyncExternalStore(progress.subscribe, readSeconds, readSeconds);
  const hasReason = state.name === "paused" && state.reason !== "student";
  return (
    <>
      <canvas ref={meterRef} aria-hidden="true" className="voice-bar__meter" data-live={live || undefined} data-gives-way={hasReason || undefined} />
      <span role="timer" className="voice-bar__timer t-label">{formatDuration(seconds)}</span>
    </>
  );
}

function PauseButton({ voice: { state, shown, pause }, controls }: VoiceProps) {
  if (shown !== state || state.name === "finalising") return <span className="voice-bar__room" />;
  const isPaused = state.name === "paused";
  const Icon = isPaused ? Play : Pause;
  return (
    <button type="button" className="icon-btn" aria-label={isPaused ? "Resume" : "Pause"} onClick={isPaused ? controls.press : pause}>
      <Icon aria-hidden="true" />
    </button>
  );
}

/** What the microphone is doing: state, input level, time, Pause and options. */
export function VoiceBar({ voice, controls }: VoiceProps) {
  const { shown } = voice;
  const text = <span aria-hidden="true">{statusText(shown)}</span>;
  if (shown.name === "limit_reached") return <div className="voice-bar t-ui">{text}</div>;
  if (shown.name === "requesting") {
    return (
      <div className="voice-bar t-ui">
        {text}
        <button type="button" className="link link--ui voice-bar__cancel" onClick={controls.pressAndFocusMic}>Cancel</button>
      </div>
    );
  }
  return (
    <div className="voice-bar t-ui">
      <span className="voice-bar__state">
        {isLive(shown) && <span className="voice-bar__dot" />}
        {text}
      </span>
      <MeterAndTimer voice={voice} />
      <span className="voice-bar__actions">
        <PauseButton voice={voice} controls={controls} />
        <Popover label="Voice options" triggerClassName="icon-btn" trigger={<Ellipsis aria-hidden="true" />}>
          <button type="button" className="link link--ui" onClick={controls.turnOff}>Turn off voice</button>
        </Popover>
      </span>
    </div>
  );
}
