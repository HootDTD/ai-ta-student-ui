import { useSyncExternalStore } from "react";
import { hintText } from "@/lib/voice/messages";
import type { VoiceController } from "./useVoice";

type VoiceWordsProps = {
  voice: VoiceController;
  /** What is already in the text. */
  spoken: string;
  /** Between phrases, say that pausing is fine. Not where the spoken text itself stands right before it. */
  reminder?: boolean;
};

const REMINDER = "Pause whenever you need to.";

export const useInterim = ({ progress }: VoiceController): string => {
  const read = () => progress.read().caption;
  return useSyncExternalStore(progress.subscribe, read, read);
};

/** The phrase being spoken, word by word. Between phrases: a hint about the microphone, or what to do. */
export function VoiceWords({ voice, spoken, reminder }: VoiceWordsProps) {
  const interim = useInterim(voice);
  if (interim !== "") {
    return interim.split(" ").map((word, index) => <span key={index} className="voice-words__in">{word} </span>);
  }
  const { state } = voice;
  if (state.name !== "listening") return null;
  const hint = hintText(state.signal);
  if (hint !== "") return <span key={hint} className="voice-words__in">{hint}</span>;
  if (spoken === "") return <span key="prompt" className="voice-words__in">Start talking. {REMINDER}</span>;
  return reminder && <span key="reminder" className="voice-words__in voice-words__late">{REMINDER}</span>;
}
