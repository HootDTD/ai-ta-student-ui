import type { AudioChunk } from "./capture";

type Phrase = { startFrame: number; endFrame: number };

type PhraseDetector = {
  push: (chunk: Pick<AudioChunk, "startFrame" | "endFrame" | "speechBand">) => { speech: boolean; phrase: Phrase | null };
  isSpeaking: () => boolean;
  finish: () => Phrase | null;
};

const QUIET_CHUNKS = 7;
const MIN_CHUNKS = 10;
const MAX_CHUNKS = 120;
const LOWEST_FLOOR_DB = -70;
const FLOOR_RISE_DB = 0.6;
const SPEECH_ABOVE_FLOOR_DB = 10;

export const createPhraseDetector = (): PhraseDetector => {
  let floor = LOWEST_FLOOR_DB;
  let phrase: Phrase | null = null;
  let length = 0;
  let quiet = 0;

  const isSpeech = (speechBand: number) => {
    const level = 20 * Math.log10(speechBand);
    const speech = level >= floor + SPEECH_ABOVE_FLOOR_DB;
    floor = Math.max(LOWEST_FLOOR_DB, Math.min(level, floor + FLOOR_RISE_DB));
    return speech;
  };

  const finish = () => {
    const finished = phrase;
    phrase = null;
    length = 0;
    return finished;
  };

  return {
    push: ({ startFrame, endFrame, speechBand }) => {
      const speech = isSpeech(speechBand);
      if (speech) phrase = { startFrame: phrase === null ? startFrame : phrase.startFrame, endFrame };
      if (phrase === null) return { speech, phrase };
      quiet = speech ? 0 : quiet + 1;
      length += 1;
      const ended = length >= MAX_CHUNKS || (length >= MIN_CHUNKS && quiet >= QUIET_CHUNKS);
      return { speech, phrase: ended ? finish() : null };
    },
    isSpeaking: () => phrase !== null,
    finish,
  };
};
