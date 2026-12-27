export const MAX_BARS = 32;
const STEPS = 5;
const BAR_WIDTH = 3;
const BAR_PITCH = 6;
const DOT_HEIGHT = 3;
const FULL_HEIGHT = 20;
const QUIETEST_DB = -60;
const LOUDEST_DB = -12;
const ATTACK_MS = 60;
const RELEASE_MS = 180;

const loudness = (level: number): number => {
  const share = (20 * Math.log10(level) - QUIETEST_DB) / (LOUDEST_DB - QUIETEST_DB);
  return Math.min(1, Math.max(0, share));
};

export const follow = (previous: number, level: number, elapsedMs: number): number => {
  const target = loudness(level);
  const settle = target > previous ? ATTACK_MS : RELEASE_MS;
  return target + (previous - target) * Math.exp(-elapsedMs / settle);
};

export const waveHeights = (history: number[], width: number): number[] => {
  const bars = Math.min(MAX_BARS, Math.floor((width + BAR_PITCH - BAR_WIDTH) / BAR_PITCH));
  return Array.from({ length: bars }, (_, bar) => {
    const share = history.at(bar - bars) ?? 0;
    return DOT_HEIGHT + share * (FULL_HEIGHT - DOT_HEIGHT);
  });
};

export const stepHeights = (share: number): number[] =>
  Array.from({ length: STEPS }, (_, step) =>
    step < Math.round(share * STEPS) ? ((step + 1) * FULL_HEIGHT) / STEPS : DOT_HEIGHT);

export const drawBars = (canvas: HTMLCanvasElement, heights: number[]): void => {
  const context = canvas.getContext("2d");
  if (context === null) return;
  const { clientWidth, clientHeight } = canvas;
  canvas.width = clientWidth * devicePixelRatio;
  canvas.height = clientHeight * devicePixelRatio;
  context.scale(devicePixelRatio, devicePixelRatio);
  context.fillStyle = getComputedStyle(canvas).color;
  heights.forEach((height, bar) => context.fillRect(bar * BAR_PITCH, (clientHeight - height) / 2, BAR_WIDTH, height));
};
