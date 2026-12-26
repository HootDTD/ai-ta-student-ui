import { parseRealtimeEvent, type RealtimeEvent } from "./realtimeEvents";

const REALTIME_URL = "wss://api.openai.com/v1/realtime?intent=transcription";

export type RealtimeSocket = { append: (audio: string) => void; commit: () => void };

type SocketListeners = { onEvent: (event: RealtimeEvent) => void; onClosed: () => void };

export const openRealtimeSocket = (
  token: string,
  { onEvent, onClosed }: SocketListeners,
  signal: AbortSignal,
): RealtimeSocket => {
  const socket = new WebSocket(REALTIME_URL, ["realtime", `openai-insecure-api-key.${token}`]);
  const receive = ({ data }: MessageEvent<unknown>) => {
    const event = parseRealtimeEvent(data);
    if (event !== null) onEvent(event);
  };
  const send = (event: object) => socket.send(JSON.stringify(event));

  socket.addEventListener("message", receive, { signal });
  socket.addEventListener("close", onClosed, { signal });
  signal.addEventListener("abort", () => socket.close());

  return {
    append: (audio) => send({ type: "input_audio_buffer.append", audio }),
    commit: () => send({ type: "input_audio_buffer.commit" }),
  };
};
