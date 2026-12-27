type AudioClock = {
  observe: (endFrame: number, receivedAt: number) => void;
  reset: () => void;
  pageTime: (frame: number) => number;
};

const WINDOW_MS = 5_000;

export const createAudioClock = (sampleRate: number): AudioClock => {
  const audioTime = (frame: number) => (frame / sampleRate) * 1_000;
  let deliveries: { receivedAt: number; offset: number }[] = [];
  let offset = 0;
  return {
    observe: (endFrame, receivedAt) => {
      deliveries = deliveries.filter((delivery) => receivedAt - delivery.receivedAt <= WINDOW_MS);
      deliveries.push({ receivedAt, offset: receivedAt - audioTime(endFrame) });
      offset = Math.min(...deliveries.map((delivery) => delivery.offset));
    },
    reset: () => {
      deliveries = [];
    },
    pageTime: (frame) => audioTime(frame) + offset,
  };
};
