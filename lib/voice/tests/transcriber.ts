import { vi } from "vitest";
import { createTranscriber } from "../transcriber";
import { SocketDouble } from "./socketDouble";
import { settle } from "./speechServer";

export const FIRST = { t0: 100, t1: 900 };
export const SECOND = { t0: 1_500, t1: 2_400 };

export const setup = () => {
  const phrases: { t0: number; t1: number; text: string }[] = [];
  const captions: string[] = [];
  const onFailed = vi.fn();
  const transcriber = createTranscriber({
    courseId: () => 101,
    onPhrase: ({ t0, t1, text }) => phrases.push({ t0, t1, text }),
    onProgress: ({ caption }) => captions.push(caption),
    onFailed,
  });
  return { transcriber, phrases, captions, onFailed };
};

export const setupConnected = async () => {
  const session = setup();
  session.transcriber.push("a", null);
  await settle();
  const socket = SocketDouble.latest();
  socket.ready();
  return { ...session, socket };
};

export const setupWithFinalPhrase = async () => {
  const session = await setupConnected();
  session.transcriber.push("b", FIRST);
  session.socket.transcribe("i1", "So this block");
  return session;
};

export const setupSecondPhraseFirst = async () => {
  const session = await setupConnected();
  session.transcriber.push("b", FIRST);
  session.transcriber.push("c", SECOND);
  session.socket.commit("i1");
  session.socket.transcribe("i2", "slides down");
  return session;
};
