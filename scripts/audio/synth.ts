export const SAMPLE_RATE = 44100;

export interface StereoBuffer {
  readonly left: Float32Array;
  readonly right: Float32Array;
}

export interface Note {
  /** Start time in seconds. */
  readonly start: number;
  /** Time until release, in seconds. */
  readonly duration: number;
  /** MIDI note number. */
  readonly note: number;
  readonly gain: number;
  /** Stereo position from -1 (left) to 1 (right). */
  readonly pan: number;
}

export interface SynthPatch {
  readonly wave: "saw" | "pulse";
  /** Pitch spread between the two oscillators, in cents. */
  readonly detune: number;
  readonly attack: number;
  /** Time constant of the decay to `sustain`, in seconds. */
  readonly decay: number;
  readonly sustain: number;
  readonly release: number;
  /** Resting low-pass cutoff in hertz. */
  readonly cutoff: number;
  /** Cutoff added at note onset, in hertz. */
  readonly sweep: number;
  /** Vibrato depth in cents. */
  readonly vibrato: number;
}

export function createStereoBuffer(length: number): StereoBuffer {
  return { left: new Float32Array(length), right: new Float32Array(length) };
}

/** Converts a name such as `C#5` to its MIDI note number. */
export function noteNumber(name: string): number {
  const match = /^([A-G])([#b]?)(\d)$/.exec(name);
  if (!match) throw new Error(`Invalid note ${name}`);
  const pitch = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }[match[1] as "C"];
  const accidental = match[2] === "#" ? 1 : match[2] === "b" ? -1 : 0;
  return (Number(match[3]) + 1) * 12 + pitch + accidental;
}

function frequency(note: number): number {
  return 440 * 2 ** ((note - 69) / 12);
}

/** PolyBLEP correction, which suppresses aliasing at a waveform step. */
function stepCorrection(phase: number, increment: number): number {
  if (phase < increment) {
    const t = phase / increment;
    return t + t - t * t - 1;
  }
  if (phase > 1 - increment) {
    const t = (phase - 1) / increment;
    return t * t + t + t + 1;
  }
  return 0;
}

function saw(phase: number, increment: number): number {
  return 2 * phase - 1 - stepCorrection(phase, increment);
}

function oscillator(wave: SynthPatch["wave"], phase: number, increment: number): number {
  if (wave === "saw") return saw(phase, increment);
  return (saw(phase, increment) - saw((phase + 0.7) % 1, increment)) * 0.8;
}

/** Adds a sample, wrapping past the end so that note tails cross the loop point. */
function addWrapped(
  target: StereoBuffer,
  index: number,
  value: number,
  leftGain: number,
  rightGain: number,
): void {
  const wrapped = index % target.left.length;
  target.left[wrapped] = (target.left[wrapped] ?? 0) + value * leftGain;
  target.right[wrapped] = (target.right[wrapped] ?? 0) + value * rightGain;
}

export function addNote(target: StereoBuffer, voice: Note & SynthPatch): void {
  const start = Math.round(voice.start * SAMPLE_RATE);
  const length = Math.round((voice.duration + voice.release) * SAMPLE_RATE);
  const angle = ((voice.pan + 1) * Math.PI) / 4;
  const leftGain = Math.cos(angle) * voice.gain;
  const rightGain = Math.sin(angle) * voice.gain;
  const base = frequency(voice.note) / SAMPLE_RATE;
  const spread = 2 ** (voice.detune / 2400);
  let phaseA = 0;
  let phaseB = 0.37;
  let low = 0;
  let band = 0;

  for (let i = 0; i < length; i += 1) {
    const time = i / SAMPLE_RATE;
    const vibratoDepth = voice.vibrato * Math.min(1, Math.max(0, (time - 0.15) / 0.2));
    const bend = 2 ** ((vibratoDepth * Math.sin(2 * Math.PI * 5.6 * time)) / 1200);
    const incrementA = base * spread * bend;
    const incrementB = (base / spread) * bend;
    phaseA = (phaseA + incrementA) % 1;
    phaseB = (phaseB + incrementB) % 1;
    const input =
      (oscillator(voice.wave, phaseA, incrementA) + oscillator(voice.wave, phaseB, incrementB)) / 2;

    const cutoff = Math.min(15000, voice.cutoff + voice.sweep * Math.exp(-time / voice.decay));
    const g = Math.tan((Math.PI * cutoff) / SAMPLE_RATE);
    const damping = 1.1;
    const high = (input - low - (g + damping) * band) / (1 + g * (g + damping));
    const bandOut = g * high + band;
    const lowOut = g * bandOut + low;
    band = g * high + bandOut;
    low = g * bandOut + lowOut;

    const attack = Math.min(1, time / voice.attack);
    const body = voice.sustain + (1 - voice.sustain) * Math.exp(-time / voice.decay);
    const release = Math.min(1, (voice.duration + voice.release - time) / voice.release);
    addWrapped(target, start + i, lowOut * attack * body * release, leftGain, rightGain);
  }
}

export function createNoise(seed: number): () => number {
  let state = seed >>> 0 || 1;
  return () => {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    return (state >>> 0) / 0x7fffffff - 1;
  };
}

export function addKick(target: StereoBuffer, start: number, gain: number): void {
  const offset = Math.round(start * SAMPLE_RATE);
  let phase = 0;
  for (let i = 0; i < 0.3 * SAMPLE_RATE; i += 1) {
    const time = i / SAMPLE_RATE;
    phase += (47 + 190 * Math.exp(-time / 0.022)) / SAMPLE_RATE;
    const fade = Math.min(1, (0.3 - time) / 0.03);
    const body = Math.sin(2 * Math.PI * phase) * Math.exp(-time / 0.13) * fade;
    addWrapped(target, offset + i, Math.tanh(body * 1.8), gain, gain);
  }
}

export function addSnare(
  target: StereoBuffer,
  start: number,
  gain: number,
  noise: () => number,
): void {
  const offset = Math.round(start * SAMPLE_RATE);
  let previous = 0;
  for (let i = 0; i < 0.24 * SAMPLE_RATE; i += 1) {
    const time = i / SAMPLE_RATE;
    const sample = noise();
    const bright = sample - previous * 0.6;
    previous = sample;
    const tone = Math.sin(2 * Math.PI * (185 * time + 2 * (1 - Math.exp(-time / 0.015))));
    const value = bright * 0.5 * Math.exp(-time / 0.065) + tone * 0.6 * Math.exp(-time / 0.045);
    addWrapped(target, offset + i, value, gain, gain);
  }
}

/** Adds a hi-hat or crash, depending on `decay` in seconds. */
export function addCymbal(
  target: StereoBuffer,
  start: number,
  gain: number,
  decay: number,
  pan: number,
  noise: () => number,
): void {
  const offset = Math.round(start * SAMPLE_RATE);
  let first = 0;
  let second = 0;
  for (let i = 0; i < decay * 6 * SAMPLE_RATE; i += 1) {
    const sample = noise();
    const value = (sample - 2 * first + second) / 4;
    second = first;
    first = sample;
    const envelope = Math.exp(-i / SAMPLE_RATE / decay);
    addWrapped(target, offset + i, value * envelope, gain * (1 - pan), gain * (1 + pan));
  }
}

/** Returns a ping-pong echo whose repeats wrap across the loop point. */
export function createEcho(
  source: StereoBuffer,
  delaySeconds: number,
  feedback: number,
): StereoBuffer {
  const length = source.left.length;
  const delay = Math.round(delaySeconds * SAMPLE_RATE);
  const output = createStereoBuffer(length);
  for (let repeat = 1; feedback ** repeat > 0.01; repeat += 1) {
    const gain = feedback ** repeat;
    const [left, right] =
      repeat % 2 === 0 ? [source.left, source.right] : [source.right, source.left];
    const shift = (delay * repeat) % length;
    for (let i = 0; i < length; i += 1) {
      const from = (i - shift + length) % length;
      output.left[i] = (output.left[i] ?? 0) + (left[from] ?? 0) * gain;
      output.right[i] = (output.right[i] ?? 0) + (right[from] ?? 0) * gain;
    }
  }
  return output;
}

export function mixInto(
  target: StereoBuffer,
  source: StereoBuffer,
  gainAt: (sample: number) => number,
): void {
  for (let i = 0; i < target.left.length; i += 1) {
    const gain = gainAt(i);
    target.left[i] = (target.left[i] ?? 0) + (source.left[i] ?? 0) * gain;
    target.right[i] = (target.right[i] ?? 0) + (source.right[i] ?? 0) * gain;
  }
}

/** Soft-clips the mix and encodes it as a 16-bit WAV with a -2.5 dBFS peak. */
export function encodeWav(mix: StereoBuffer, drive: number): Buffer {
  const left = mix.left.map((value) => Math.tanh(value * drive));
  const right = mix.right.map((value) => Math.tanh(value * drive));
  let peak = 0;
  for (const channel of [left, right])
    for (const value of channel) peak = Math.max(peak, Math.abs(value));
  const scale = (10 ** (-2.5 / 20) / (peak || 1)) * 32767;

  const dataSize = left.length * 4;
  const wav = Buffer.alloc(44 + dataSize);
  wav.write("RIFF", 0);
  wav.writeUInt32LE(36 + dataSize, 4);
  wav.write("WAVEfmt ", 8);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(2, 22);
  wav.writeUInt32LE(SAMPLE_RATE, 24);
  wav.writeUInt32LE(SAMPLE_RATE * 4, 28);
  wav.writeUInt16LE(4, 32);
  wav.writeUInt16LE(16, 34);
  wav.write("data", 36);
  wav.writeUInt32LE(dataSize, 40);
  for (let i = 0; i < left.length; i += 1) {
    wav.writeInt16LE(Math.round((left[i] ?? 0) * scale), 44 + i * 4);
    wav.writeInt16LE(Math.round((right[i] ?? 0) * scale), 46 + i * 4);
  }
  return wav;
}
