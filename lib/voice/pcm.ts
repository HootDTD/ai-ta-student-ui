const MAX_SAMPLE = 0x7fff;

export const toBase64Pcm16 = (samples: Float32Array): string => {
  const pcm = new DataView(new ArrayBuffer(samples.length * 2));
  samples.forEach((sample, index) => {
    pcm.setInt16(index * 2, Math.round(Math.min(1, Math.max(-1, sample)) * MAX_SAMPLE), true);
  });
  return btoa(String.fromCharCode(...new Uint8Array(pcm.buffer)));
};
