import { execFileSync } from "node:child_process";
import { mkdirSync } from "node:fs";
import { join, resolve } from "node:path";
import {
  BARS_PER_SECTION,
  RACE_TRACKS,
  STEPS_PER_BAR,
  type Chord,
  type RaceTrack,
  type Section,
} from "./raceTracks";
import {
  addCymbal,
  addKick,
  addNote,
  addSnare,
  createEcho,
  createNoise,
  createStereoBuffer,
  encodeWav,
  mixInto,
  noteNumber,
  SAMPLE_RATE,
  type StereoBuffer,
} from "./synth";

interface Stems {
  readonly drums: StereoBuffer;
  readonly bass: StereoBuffer;
  readonly chords: StereoBuffer;
  readonly arpeggio: StereoBuffer;
  readonly lead: StereoBuffer;
}

interface BarPosition {
  readonly track: RaceTrack;
  readonly section: Section;
  readonly chord: Chord;
  /** Bar index within the section. */
  readonly bar: number;
  /** First step of the bar, counted from the start of the track. */
  readonly barStep: number;
  /** Converts a step, counted from the start of the track, to seconds. */
  readonly clock: (step: number) => number;
}

function hitSteps(pattern: string): number[] {
  return [...pattern].flatMap((mark, step) => (mark === "." ? [] : [step]));
}

function parsePhrase(phrase: string): { note: string | null; step: number; steps: number }[] {
  let step = 0;
  const notes = phrase.split(" ").map((token) => {
    const [name = "", length = ""] = token.split(":");
    const parsed = { note: name === "-" ? null : name, step, steps: Number(length) };
    step += parsed.steps;
    return parsed;
  });
  if (step !== STEPS_PER_BAR) throw new Error(`Phrase "${phrase}" spans ${step} steps`);
  return notes;
}

function harmonyNote(melody: number, chord: Chord): number {
  const candidates = chord.tones.flatMap((tone) => [noteNumber(tone), noteNumber(tone) + 12]);
  const below = candidates.filter((note) => note <= melody - 3);
  return Math.max(...below, noteNumber(chord.tones[0]));
}

function addAccompaniment(stems: Stems, position: BarPosition): void {
  const { track, section, chord, barStep, clock } = position;
  const place = (step: number, steps: number) => {
    const start = clock(barStep + step);
    return { start, duration: clock(barStep + step + steps) - start };
  };
  for (const { step, steps, offset } of track.bass) {
    const note = noteNumber(chord.bass) + offset;
    addNote(stems.bass, {
      ...track.bassPatch,
      ...place(step, steps),
      note,
      gain: track.bassGain,
      pan: 0,
    });
  }
  const { start, duration } = place(0, STEPS_PER_BAR);
  chord.tones.forEach((tone, index) => {
    addNote(stems.chords, {
      ...section.chordPatch,
      start,
      duration: duration * 0.96,
      note: noteNumber(tone),
      gain: track.chordGain,
      pan: (index - 1) * 0.7,
    });
  });
  const ladder = [...chord.tones.map(noteNumber), noteNumber(chord.tones[0]) + 12];
  for (let step = 0; step < STEPS_PER_BAR; step += 1) {
    const rung = track.arpeggio[step % track.arpeggio.length] ?? 0;
    const note = ladder[rung];
    if (note === undefined) throw new Error(`${track.id} has no arpeggio rung ${rung}`);
    const pan = step % 2 === 0 ? -0.5 : 0.5;
    addNote(stems.arpeggio, {
      ...track.arpeggioPatch,
      ...place(step, 0.6),
      note: note + 12,
      gain: section.arpeggioGain,
      pan,
    });
  }
}

function addMelody(target: StereoBuffer, position: BarPosition): void {
  const { track, section, chord, bar, barStep, clock } = position;
  const phrase = section.melody[bar];
  if (!phrase) return;
  for (const { note, step, steps } of parsePhrase(phrase)) {
    if (note === null) continue;
    const start = clock(barStep + step);
    const duration = (clock(barStep + step + steps) - start) * 0.88;
    const pitch = noteNumber(note);
    const play = (playedNote: number, level: number, pan: number) =>
      addNote(target, {
        ...section.lead,
        start,
        duration,
        note: playedNote,
        gain: track.leadGain * level,
        pan,
      });
    play(pitch, 1, 0.05);
    if (section.harmony) play(harmonyNote(pitch, chord), 0.5, -0.35);
  }
}

function addDrumBar(target: StereoBuffer, position: BarPosition, noise: () => number): void {
  const { section, bar, barStep, clock } = position;
  const { groove } = section;
  const at = (step: number) => clock(barStep + step);
  if (bar === 0) addCymbal(target, at(0), 0.4, 0.45, 0.15, noise);
  for (const step of hitSteps(groove.kick)) addKick(target, at(step), 0.55);
  if (bar >= section.snareFromBar)
    for (const step of hitSteps(groove.snare)) addSnare(target, at(step), 0.55, noise);
  if (bar === BARS_PER_SECTION - 1)
    [10, 13, 14, 15].forEach((step, index) =>
      addSnare(target, at(step), 0.28 + index * 0.07, noise),
    );
  for (const step of hitSteps(groove.hat)) {
    const mark = groove.hat[step];
    if (mark === "o") addCymbal(target, at(step), 0.3, 0.06, -0.2, noise);
    else addCymbal(target, at(step), mark === "X" ? 0.2 : 0.12, 0.018, 0.2, noise);
  }
}

/** Returns the gain at each sample, dipping by `depth` on every kick. */
function createDucking(
  kickTimes: readonly number[],
  length: number,
  depth: number,
): (sample: number) => number {
  const gains = new Float32Array(length).fill(1);
  for (const time of kickTimes) {
    const start = Math.round(time * SAMPLE_RATE);
    for (let i = 0; i < 0.22 * SAMPLE_RATE && start + i < length; i += 1)
      gains[start + i] = 1 - depth * Math.exp(-i / SAMPLE_RATE / 0.06);
  }
  return (sample) => gains[sample] ?? 1;
}

/** Renders one loop of a track as a WAV file. */
function renderRaceTrack(track: RaceTrack): Buffer {
  const stepSeconds = 60 / track.bpm / 4;
  const clock = (step: number) => step * stepSeconds;
  const totalSteps = track.sections.length * BARS_PER_SECTION * STEPS_PER_BAR;
  const length = Math.round(clock(totalSteps) * SAMPLE_RATE);
  const stems: Stems = {
    drums: createStereoBuffer(length),
    bass: createStereoBuffer(length),
    chords: createStereoBuffer(length),
    arpeggio: createStereoBuffer(length),
    lead: createStereoBuffer(length),
  };
  const noise = createNoise(20260);
  const kickTimes: number[] = [];

  track.sections.forEach((section, sectionIndex) => {
    if (section.chords.length !== BARS_PER_SECTION)
      throw new Error(`${track.id} section ${sectionIndex} needs ${BARS_PER_SECTION} chords`);
    section.chords.forEach((chord, bar) => {
      const barStep = (sectionIndex * BARS_PER_SECTION + bar) * STEPS_PER_BAR;
      const position: BarPosition = { track, section, chord, bar, barStep, clock };
      addAccompaniment(stems, position);
      addDrumBar(stems.drums, position, noise);
      addMelody(stems.lead, position);
      kickTimes.push(...hitSteps(section.groove.kick).map((step) => clock(barStep + step)));
    });
  });

  const duck = createDucking(kickTimes, length, track.ducking);
  const echoDelay = stepSeconds * 3;
  const mix = createStereoBuffer(length);
  mixInto(mix, stems.drums, () => 1);
  mixInto(mix, stems.bass, duck);
  mixInto(mix, stems.chords, duck);
  mixInto(mix, stems.arpeggio, duck);
  mixInto(mix, stems.lead, () => 1);
  mixInto(mix, createEcho(stems.lead, echoDelay, 0.35), () => 0.6);
  mixInto(mix, createEcho(stems.arpeggio, echoDelay, 0.4), () => 0.6);
  return encodeWav(mix, track.drive);
}

const outputArgument = process.argv[2];
if (!outputArgument)
  throw new Error("Usage: tsx scripts/audio/renderRaceMusic.ts <output-directory>");
const outputDirectory = resolve(outputArgument);
mkdirSync(outputDirectory, { recursive: true });
for (const track of RACE_TRACKS) {
  const output = join(outputDirectory, `${track.id}.mp3`);
  execFileSync(
    "ffmpeg",
    ["-y", "-v", "error", "-i", "pipe:0", "-c:a", "libmp3lame", "-b:a", "128k", output],
    { input: renderRaceTrack(track) },
  );
}
