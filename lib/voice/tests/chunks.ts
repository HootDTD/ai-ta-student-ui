const CHUNK_FRAMES = 4_800;

export const chunksAt = (levels: number[]) =>
  levels.map((decibels, index) => ({
    startFrame: index * CHUNK_FRAMES,
    endFrame: (index + 1) * CHUNK_FRAMES,
    rms: 10 ** (decibels / 20),
    speechBand: 10 ** (decibels / 20),
  }));

export const hold = (decibels: number, seconds: number): number[] =>
  Array.from({ length: Math.round(seconds * 10) }, () => decibels);
