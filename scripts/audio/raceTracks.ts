import type { SynthPatch } from "./synth";

export const STEPS_PER_BAR = 16;
export const BARS_PER_SECTION = 8;

export interface Chord {
  readonly bass: string;
  readonly tones: readonly [string, string, string];
}

/** One bar of drums, with one character per step and `.` as a rest. */
export interface Groove {
  readonly kick: string;
  readonly snare: string;
  /** `o` is open, `X` is an accented closed hit, and `x` is a quiet one. */
  readonly hat: string;
}

export interface Section {
  readonly chords: readonly Chord[];
  /** One `note:steps` phrase per bar, where `-` is a rest. */
  readonly melody: readonly string[];
  readonly lead: SynthPatch;
  /** Whether a second lead plays a chord tone below the melody. */
  readonly harmony: boolean;
  readonly chordPatch: SynthPatch;
  readonly arpeggioGain: number;
  readonly groove: Groove;
  /** First bar of the section in which the snare plays. */
  readonly snareFromBar: number;
}

export interface BassHit {
  readonly step: number;
  readonly steps: number;
  /** Semitones above the chord's bass note. */
  readonly offset: number;
}

export interface RaceTrack {
  readonly id: string;
  readonly bpm: number;
  readonly sections: readonly Section[];
  readonly bass: readonly BassHit[];
  readonly bassPatch: SynthPatch;
  readonly bassGain: number;
  readonly chordGain: number;
  readonly arpeggioPatch: SynthPatch;
  /** Chord-ladder index per step, repeated through the bar. */
  readonly arpeggio: readonly number[];
  readonly leadGain: number;
  /** Depth of the volume dip on each kick, from 0 to 1. */
  readonly ducking: number;
  readonly drive: number;
}

const C: Chord = { bass: "C2", tones: ["C4", "E4", "G4"] };
const Dm: Chord = { bass: "D2", tones: ["D4", "F4", "A4"] };
const D: Chord = { bass: "D2", tones: ["D4", "F#4", "A4"] };
const Eb: Chord = { bass: "Eb2", tones: ["Eb4", "G4", "Bb4"] };
const Em: Chord = { bass: "E2", tones: ["E4", "G4", "B4"] };
const F: Chord = { bass: "F2", tones: ["C4", "F4", "A4"] };
const G: Chord = { bass: "G2", tones: ["D4", "G4", "B4"] };
const Gm: Chord = { bass: "G2", tones: ["D4", "G4", "Bb4"] };
const A: Chord = { bass: "A1", tones: ["C#4", "E4", "A4"] };
const Am: Chord = { bass: "A1", tones: ["C4", "E4", "A4"] };
const B: Chord = { bass: "B1", tones: ["D#4", "F#4", "B4"] };
const Bb: Chord = { bass: "Bb1", tones: ["D4", "F4", "Bb4"] };

const PULSE_LEAD: SynthPatch = {
  wave: "pulse",
  detune: 12,
  attack: 0.004,
  decay: 0.18,
  sustain: 0.65,
  release: 0.05,
  cutoff: 5500,
  sweep: 4500,
  vibrato: 14,
};

const SAW_BASS: SynthPatch = {
  wave: "saw",
  detune: 8,
  attack: 0.003,
  decay: 0.09,
  sustain: 0.55,
  release: 0.03,
  cutoff: 420,
  sweep: 2200,
  vibrato: 0,
};

const DARK_PAD: SynthPatch = {
  wave: "saw",
  detune: 22,
  attack: 0.03,
  decay: 0.5,
  sustain: 0.8,
  release: 0.12,
  cutoff: 1500,
  sweep: 900,
  vibrato: 0,
};

const PULSE_ARPEGGIO: SynthPatch = {
  wave: "pulse",
  detune: 6,
  attack: 0.002,
  decay: 0.05,
  sustain: 0.25,
  release: 0.04,
  cutoff: 4200,
  sweep: 3000,
  vibrato: 0,
};

function downhillDrive(): RaceTrack {
  const verse = [Dm, Dm, Bb, C, Dm, F, Gm, A];
  const hook = [
    "A4:3 D5:3 F5:2 E5:3 D5:3 C5:2",
    "D5:6 -:2 A4:2 C5:2 D5:2 F5:2",
    "F5:3 G5:3 F5:2 D5:4 Bb4:4",
    "E5:3 F5:3 G5:2 C5:6 -:2",
    "A5:3 G5:3 F5:2 A5:3 D5:3 E5:2",
    "F5:6 C5:2 F5:2 G5:2 A5:2 C6:2",
    "Bb5:3 A5:3 G5:2 D5:4 G5:4",
    "A5:4 E5:4 C#5:4 E5:4",
  ];
  const bridge = [
    "D5:8 G5:4 Bb5:4",
    "G5:8 E5:4 C5:4",
    "A5:6 G5:2 F5:4 C5:4",
    "D5:12 -:4",
    "Bb5:6 A5:2 G5:4 D5:4",
    "F5:6 E5:2 D5:4 A4:4",
    "G5:4 Bb5:4 Eb6:4 D6:4",
    "C#6:8 A5:2 B5:2 C#6:2 E6:2",
  ];
  const drive: Section = {
    chords: verse,
    melody: hook,
    lead: PULSE_LEAD,
    harmony: false,
    chordPatch: DARK_PAD,
    arpeggioGain: 0.09,
    groove: { kick: "x...x...x...x...", snare: "....x.......x...", hat: "XxoxXxoxXxoxXxox" },
    snareFromBar: 0,
  };
  return {
    id: "downhill-drive",
    bpm: 150,
    sections: [
      { ...drive, melody: [], arpeggioGain: 0.17, snareFromBar: 4 },
      drive,
      {
        ...drive,
        chords: [Gm, C, F, Bb, Gm, Dm, Eb, A],
        melody: bridge,
        chordPatch: { ...DARK_PAD, cutoff: 2600 },
        groove: { ...drive.groove, kick: "x.....x...x.....", snare: "........x......." },
      },
      { ...drive, harmony: true },
    ],
    bass: Array.from({ length: 8 }, (_, index) => ({
      step: index * 2,
      steps: 1.5,
      offset: index % 2 === 1 ? 12 : 0,
    })),
    bassPatch: SAW_BASS,
    bassGain: 0.42,
    chordGain: 0.13,
    arpeggioPatch: PULSE_ARPEGGIO,
    arpeggio: [0, 1, 2, 3, 2, 1, 3, 2],
    leadGain: 0.38,
    ducking: 0.6,
    drive: 1.2,
  };
}

/** Urgent companion to Downhill Drive, with a rolling bass and a saw lead. */
function finalLap(): RaceTrack {
  const hook = [
    "E5:2 B4:1 E5:1 G5:2 F#5:2 E5:4 B4:4",
    "-:2 E5:2 G5:2 C6:2 B5:6 G5:2",
    "B5:3 A5:1 G5:4 D5:4 G5:2 A5:2",
    "F#5:6 A5:2 D5:6 -:2",
    "E5:2 B4:1 E5:1 G5:2 F#5:2 E5:4 B5:4",
    "-:2 C6:2 B5:2 G5:2 E5:4 G5:4",
    "A5:3 B5:1 C6:4 E6:4 C6:4",
    "B5:4 F#5:2 A5:2 B5:4 D#6:4",
  ];
  const bridge = [
    "G5:12 E5:4",
    "A5:8 F#5:4 D5:4",
    "B5:6 D6:2 B5:4 G5:4",
    "E5:12 -:4",
    "E5:4 G5:4 C6:6 B5:2",
    "A5:4 D6:4 F#6:6 E6:2",
    "D#6:8 B5:4 F#5:4",
    "B5:2 C6:2 B5:2 A5:2 F#5:2 A5:2 B5:4",
  ];
  const sprint: Section = {
    chords: [Em, C, G, D, Em, C, Am, B],
    melody: hook,
    lead: { ...PULSE_LEAD, wave: "saw", detune: 16, cutoff: 4200 },
    harmony: false,
    chordPatch: DARK_PAD,
    arpeggioGain: 0.08,
    groove: { kick: "x...x...x...x...", snare: "....x.......x..x", hat: "x.oxx.oxx.oxx.ox" },
    snareFromBar: 0,
  };
  return {
    id: "final-lap",
    bpm: 160,
    sections: [
      { ...sprint, melody: [], arpeggioGain: 0.17, snareFromBar: 4 },
      sprint,
      {
        ...sprint,
        chords: [C, D, G, Em, C, D, B, B],
        melody: bridge,
        lead: PULSE_LEAD,
        chordPatch: { ...DARK_PAD, cutoff: 2600 },
        groove: { kick: "x.....x...x.....", snare: "........x.......", hat: "X.x.X.x.X.x.X.x." },
      },
      { ...sprint, harmony: true },
    ],
    bass: [0, 4, 8, 12].flatMap((beat) => [
      { step: beat + 1, steps: 0.8, offset: 0 },
      { step: beat + 2, steps: 0.8, offset: 0 },
      { step: beat + 3, steps: 0.8, offset: 12 },
    ]),
    bassPatch: SAW_BASS,
    bassGain: 0.46,
    chordGain: 0.13,
    arpeggioPatch: PULSE_ARPEGGIO,
    arpeggio: [3, 1, 2, 0, 3, 2, 1, 2],
    leadGain: 0.38,
    ducking: 0.5,
    drive: 1.2,
  };
}

export const RACE_TRACKS: readonly RaceTrack[] = [downhillDrive(), finalLap()];
