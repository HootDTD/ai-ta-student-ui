import type { SpeechItem } from "@/lib/inputs/contract";
import type { RealtimeSocket } from "./realtimeSocket";

export type PhraseTimes = Pick<SpeechItem, "t0" | "t1">;

type Phrase = {
  audio: string[];
  times: PhraseTimes | null;
  itemId: string | null;
  confirmed: boolean;
  heard: string;
  text: string | null;
};

export const createPhraseQueue = (onFinal: (phrase: SpeechItem) => void) => {
  let phrases: Phrase[] = [];
  let delivered = 0;

  const undelivered = () => phrases.slice(delivered);
  const unfinished = () => phrases.filter(({ text }) => text === null);

  const isSettled = () => unfinished().every(({ times }) => times === null);

  const current = (): Phrase => {
    const last = phrases.at(-1);
    if (last?.times === null) return last;
    const phrase: Phrase = { audio: [], times: null, itemId: null, confirmed: false, heard: "", text: null };
    phrases.push(phrase);
    return phrase;
  };

  const bind = (phrase: Phrase, itemId: string) => {
    if (phrase.itemId === null) phrase.heard = "";
    phrase.itemId = itemId;
  };

  const deliver = () => {
    for (const phrase of undelivered()) {
      const { times, text } = phrase;
      if (times === null || text === null) return;
      phrase.audio = [];
      delivered += 1;
      if (text.trim() !== "") onFinal({ id: crypto.randomUUID(), ...times, text });
    }
  };

  const clear = () => {
    phrases = [];
    delivered = 0;
  };

  return {
    clear,
    append: (audio: string) => current().audio.push(audio),
    end: (times: PhraseTimes) => {
      current().times = times;
    },
    isSettled,
    waitingChunks: () => undelivered().reduce((chunks, { audio }) => chunks + audio.length, 0),
    progress: () => ({
      caption: undelivered().map(({ text, heard }) => (text ?? heard).trim()).filter((words) => words !== "").join(" "),
      outstanding: !isSettled(),
    }),
    hear: (itemId: string, delta: string) => {
      const phrase = phrases.find((known) => known.itemId === itemId) ?? phrases.find((unbound) => unbound.itemId === null);
      if (phrase === undefined) return;
      bind(phrase, itemId);
      phrase.heard += delta;
    },
    confirm: (itemId: string) => {
      const phrase = phrases.find(({ times, confirmed }) => times !== null && !confirmed);
      if (phrase === undefined) return;
      bind(phrase, itemId);
      phrase.confirmed = true;
    },
    complete: (itemId: string, transcript: string) => {
      const phrase = unfinished().find((known) => known.itemId === itemId);
      if (phrase === undefined) return;
      phrase.text = transcript;
      deliver();
    },
    disconnect: () => {
      for (const phrase of unfinished()) {
        phrase.itemId = null;
        phrase.confirmed = false;
      }
    },
    replay: (socket: RealtimeSocket) => {
      for (const { audio, times } of unfinished()) {
        audio.forEach(socket.append);
        if (times !== null) socket.commit();
      }
    },
    settle: () => {
      for (const phrase of unfinished()) phrase.text = phrase.heard;
      deliver();
      clear();
    },
  };
};
