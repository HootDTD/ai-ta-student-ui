import type { AudioChunk } from "./capture";

type Signal = "listening" | "quiet" | "long_silence" | "no_input" | "inactivity_warning" | "inactive";

type SignalState = { push: (chunk: Pick<AudioChunk, "rms" | "speechBand">, speech: boolean) => Signal };

const CLEAR_SPEECH_BAND = 10 ** (-45 / 20);
const QUIET_GAP_CHUNKS = 10;
const NO_INPUT_CHUNKS = 20;
const QUIET_CHUNKS = 40;
const LONG_SILENCE_CHUNKS = 80;
const INACTIVITY_WARNING_CHUNKS = 900;
const INACTIVE_CHUNKS = 1_200;

type Runs = { zero: number; sinceSpeech: number; quietTalk: number };

const toSignal = ({ zero, sinceSpeech, quietTalk }: Runs): Signal => {
  if (sinceSpeech >= INACTIVE_CHUNKS) return "inactive";
  if (sinceSpeech >= INACTIVITY_WARNING_CHUNKS) return "inactivity_warning";
  if (zero >= NO_INPUT_CHUNKS) return "no_input";
  if (quietTalk >= QUIET_CHUNKS) return "quiet";
  if (sinceSpeech >= LONG_SILENCE_CHUNKS) return "long_silence";
  return "listening";
};

export const createSignalState = (): SignalState => {
  let zero = 0;
  let sinceSpeech = 0;
  let quietTalk = 0;
  return {
    push: ({ rms, speechBand }, speech) => {
      zero = rms === 0 ? zero + 1 : 0;
      sinceSpeech = speech ? 0 : sinceSpeech + 1;
      if (sinceSpeech >= QUIET_GAP_CHUNKS || (speech && speechBand >= CLEAR_SPEECH_BAND)) quietTalk = 0;
      else if (speech || quietTalk > 0) quietTalk += 1;
      return toSignal({ zero, sinceSpeech, quietTalk });
    },
  };
};
