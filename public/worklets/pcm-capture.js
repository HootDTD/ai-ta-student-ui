const OUTPUT_RATE = 24_000;
const CHUNK_SAMPLES = OUTPUT_RATE / 10;
const BUTTERWORTH_Q = [0.5176, 0.7071, 1.9319];
const SPEECH_LOW_HZ = 300;
const SPEECH_HIGH_HZ = 3_400;

class Biquad {
  constructor(type, frequency, rate, q) {
    const cos = Math.cos((2 * Math.PI * frequency) / rate);
    const alpha = Math.sin((2 * Math.PI * frequency) / rate) / (2 * q);
    const edge = type === "lowpass" ? 1 - cos : 1 + cos;
    this.b0 = edge / 2 / (1 + alpha);
    this.b1 = (type === "lowpass" ? edge : -edge) / (1 + alpha);
    this.a1 = (-2 * cos) / (1 + alpha);
    this.a2 = (1 - alpha) / (1 + alpha);
    this.z1 = 0;
    this.z2 = 0;
  }

  filter(x) {
    const y = this.b0 * x + this.z1;
    this.z1 = this.b1 * x - this.a1 * y + this.z2;
    this.z2 = this.b0 * x - this.a2 * y;
    return y;
  }
}

const filterAll = (filters, x) => {
  let y = x;
  for (const filter of filters) y = filter.filter(y);
  return y;
};

class PcmCapture extends AudioWorkletProcessor {
  constructor() {
    super();
    const cutoff = 0.4 * Math.min(sampleRate, OUTPUT_RATE);
    this.antiAlias = BUTTERWORTH_Q.map((q) => new Biquad("lowpass", cutoff, sampleRate, q));
    this.speechBand = [
      new Biquad("highpass", SPEECH_LOW_HZ, OUTPUT_RATE, Math.SQRT1_2),
      new Biquad("lowpass", SPEECH_HIGH_HZ, OUTPUT_RATE, Math.SQRT1_2),
    ];
    this.step = sampleRate / OUTPUT_RATE;
    this.nextOutput = 0;
    this.previous = 0;
    this.samples = new Float32Array(CHUNK_SAMPLES);
    this.startChunk();
  }

  startChunk() {
    this.length = 0;
    this.inputCount = 0;
    this.inputEnergy = 0;
    this.speechEnergy = 0;
  }

  process(inputs) {
    const input = inputs[0][0];
    if (input === undefined) return true;
    for (let i = 0; i < input.length; i += 1) this.read(input[i], currentFrame + i);
    return true;
  }

  read(x, frame) {
    this.inputEnergy += x * x;
    this.inputCount += 1;
    const current = filterAll(this.antiAlias, x);
    while (this.nextOutput <= 0) {
      this.write(current + (current - this.previous) * this.nextOutput, frame);
      this.nextOutput += this.step;
    }
    this.nextOutput -= 1;
    this.previous = current;
  }

  write(sample, frame) {
    if (this.length === 0) this.startFrame = frame;
    const band = filterAll(this.speechBand, sample);
    this.speechEnergy += band * band;
    this.samples[this.length] = sample;
    this.length += 1;
    if (this.length === CHUNK_SAMPLES) this.post();
  }

  post() {
    this.port.postMessage({
      samples: this.samples,
      startFrame: this.startFrame,
      endFrame: this.startFrame + CHUNK_SAMPLES * this.step,
      rms: Math.sqrt(this.inputEnergy / this.inputCount),
      speechBand: Math.sqrt(this.speechEnergy / CHUNK_SAMPLES),
    });
    this.startChunk();
  }
}

registerProcessor("pcm-capture", PcmCapture);
