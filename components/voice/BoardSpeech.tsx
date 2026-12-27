import { useRef, useState } from "react";
import { isSessionOpen } from "@/lib/voice/voiceState";
import type { VoiceController } from "./useVoice";
import type { VoiceControls } from "./useVoiceControls";
import { hasVoiceBar, VoiceBar, VoiceStatus } from "./VoiceBar";
import { VoiceButton } from "./VoiceButton";
import { useInterim, VoiceWords } from "./VoiceWords";
import { voiceAlert } from "./voiceAlert";

type BoardSpeechProps = { voice: VoiceController; controls: VoiceControls; spoken: string };

function BoardTranscript({ voice, spoken }: Pick<BoardSpeechProps, "voice" | "spoken">) {
  const [expanded, setExpanded] = useState(false);
  return (
    <button type="button" className="board-panel board-transcript" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
      <span className="board-transcript__words"><span>{spoken} <span className="board-transcript__interim"><VoiceWords voice={voice} spoken={spoken} /></span></span></span>
    </button>
  );
}

/** The same microphone session on the board: errors, the last words, the voice bar and Talk. */
export function BoardSpeech({ voice, controls, spoken }: BoardSpeechProps) {
  const micRef = useRef<HTMLButtonElement>(null);
  const alert = voiceAlert(voice.state);
  const hasBar = hasVoiceBar(voice);
  const interim = useInterim(voice);
  const hasWords = spoken !== "" || interim !== "" || voice.state.name === "listening";
  const thenFocusMic = (act: () => void) => () => {
    act();
    micRef.current?.focus();
  };
  const boardControls = {
    ...controls,
    micRef,
    pressAndFocusMic: thenFocusMic(controls.press),
    turnOff: thenFocusMic(controls.turnOff),
  };
  return (
    <div className="board-speech" data-open={hasBar || undefined}>
      <VoiceStatus voice={voice} />
      {alert && (
        <p role="alert" className="board-panel board-note t-ui">
          <span className="board-note__text">{alert.text}</span>
          {alert.retry && <button type="button" className="board-note__action" onClick={boardControls.pressAndFocusMic}><span className="link link--ui link--strong">{alert.retry}</span></button>}
        </p>
      )}
      {hasWords && isSessionOpen(voice.shown) && <BoardTranscript voice={voice} spoken={spoken} />}
      <div className="board-speech__row">
        {hasBar && <div className="board-panel board-speech__bar"><VoiceBar voice={voice} controls={boardControls} /></div>}
        {controls.available && <VoiceButton voice={voice} controls={boardControls} place="board" />}
      </div>
    </div>
  );
}
