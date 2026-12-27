import { writeFileSync } from "node:fs";
import { join } from "node:path";

const SAMPLE_RATE = 16_000;
const HEADER_BYTES = 44;

const wav = (seconds, sampleAt) => {
  const samples = Int16Array.from({ length: seconds * SAMPLE_RATE }, (_, i) => Math.round(sampleAt(i / SAMPLE_RATE) * 0x7fff));
  const file = Buffer.alloc(HEADER_BYTES + samples.length * 2);
  file.write("RIFF", 0);
  file.writeUInt32LE(file.length - 8, 4);
  file.write("WAVEfmt ", 8);
  file.writeUInt32LE(16, 16);
  file.writeUInt16LE(1, 20);
  file.writeUInt16LE(1, 22);
  file.writeUInt32LE(SAMPLE_RATE, 24);
  file.writeUInt32LE(SAMPLE_RATE * 2, 28);
  file.writeUInt16LE(2, 32);
  file.writeUInt16LE(16, 34);
  file.write("data", 36);
  file.writeUInt32LE(samples.length * 2, 40);
  samples.forEach((sample, i) => file.writeInt16LE(sample, HEADER_BYTES + i * 2));
  return file;
};

const tone = (t, frequency) => Math.sin(2 * Math.PI * frequency * t);
const syllables = (t) => Math.sin(4 * Math.PI * t) ** 2;
const voice = (t) => (tone(t, 200) + tone(t, 600) + tone(t, 1_200) + tone(t, 2_400)) / 4;

const fixtures = {
  "tone-bursts.wav": wav(3, (t) => (t < 2 ? 0.25 * tone(t, 440) : 0)),
  "silence.wav": wav(1, () => 0),
  "quiet-speech.wav": wav(2, (t) => (t < 1.5 ? 0.012 * syllables(t) * voice(t) : 0)),
};

const [directory] = process.argv.slice(2);
if (directory === undefined) {
  console.error("Usage: node make-wav.mjs <output directory>");
  process.exit(2);
}
for (const [name, file] of Object.entries(fixtures)) writeFileSync(join(directory, name), file);
