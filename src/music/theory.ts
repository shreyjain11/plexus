/** Music theory for Plexus: scales, chords, voicings and the melody ladder. */

export const NOTE_NAMES = ["C", "D♭", "D", "E♭", "E", "F", "F♯", "G", "A♭", "A", "B♭", "B"] as const;

export type ScaleId =
  | "major"
  | "minor"
  | "dorian"
  | "mixolydian"
  | "lydian"
  | "phrygian"
  | "harmonic"
  | "pentaMajor"
  | "pentaMinor"
  | "blues";

export const SCALES: Record<ScaleId, { name: string; steps: number[]; minor: boolean }> = {
  major: { name: "Major", steps: [0, 2, 4, 5, 7, 9, 11], minor: false },
  minor: { name: "Minor", steps: [0, 2, 3, 5, 7, 8, 10], minor: true },
  dorian: { name: "Dorian", steps: [0, 2, 3, 5, 7, 9, 10], minor: true },
  mixolydian: { name: "Mixolydian", steps: [0, 2, 4, 5, 7, 9, 10], minor: false },
  lydian: { name: "Lydian", steps: [0, 2, 4, 6, 7, 9, 11], minor: false },
  phrygian: { name: "Phrygian", steps: [0, 1, 3, 5, 7, 8, 10], minor: true },
  harmonic: { name: "Harmonic minor", steps: [0, 2, 3, 5, 7, 8, 11], minor: true },
  pentaMajor: { name: "Major pentatonic", steps: [0, 2, 4, 7, 9], minor: false },
  pentaMinor: { name: "Minor pentatonic", steps: [0, 3, 5, 7, 10], minor: true },
  blues: { name: "Blues", steps: [0, 3, 5, 6, 7, 10], minor: true },
};

export type Quality =
  | "maj"
  | "min"
  | "7"
  | "maj7"
  | "min7"
  | "sus2"
  | "sus4"
  | "dim"
  | "add9"
  | "min9"
  | "maj9"
  | "6";

export const QUALITIES: Record<Quality, { label: string; tones: number[]; minor: boolean }> = {
  maj: { label: "", tones: [0, 4, 7], minor: false },
  min: { label: "m", tones: [0, 3, 7], minor: true },
  "7": { label: "7", tones: [0, 4, 7, 10], minor: false },
  maj7: { label: "maj7", tones: [0, 4, 7, 11], minor: false },
  min7: { label: "m7", tones: [0, 3, 7, 10], minor: true },
  sus2: { label: "sus2", tones: [0, 2, 7], minor: false },
  sus4: { label: "sus4", tones: [0, 5, 7], minor: false },
  dim: { label: "dim", tones: [0, 3, 6], minor: true },
  add9: { label: "add9", tones: [0, 4, 7, 14], minor: false },
  min9: { label: "m9", tones: [0, 3, 7, 10, 14], minor: true },
  maj9: { label: "maj9", tones: [0, 4, 7, 11, 14], minor: false },
  "6": { label: "6", tones: [0, 4, 7, 9], minor: false },
};

export interface Chord {
  /** Pitch class 0–11. */
  root: number;
  quality: Quality;
}

export type SnapMode = "scale" | "chord" | "chromatic";

export const mod12 = (n: number): number => ((n % 12) + 12) % 12;

export function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

export function noteName(midi: number, withOctave = false): string {
  const name = NOTE_NAMES[mod12(midi)]!;
  return withOctave ? `${name}${Math.floor(midi / 12) - 1}` : name;
}

export function chordName(c: Chord): string {
  return NOTE_NAMES[mod12(c.root)]! + QUALITIES[c.quality].label;
}

const ROMAN = ["I", "♭II", "II", "♭III", "III", "IV", "♯IV", "V", "♭VI", "VI", "♭VII", "VII"];

/** Roman-numeral function of a chord inside a key (lowercase = minor). */
export function roman(c: Chord, keyRoot: number): string {
  const r = ROMAN[mod12(c.root - keyRoot)]!;
  const q = QUALITIES[c.quality];
  const base = q.minor ? r.toLowerCase() : r;
  return c.quality === "dim" ? `${base}°` : base;
}

export function chordPitchClasses(c: Chord): number[] {
  return QUALITIES[c.quality].tones.map((t) => mod12(c.root + t));
}

/**
 * Voice a chord for the pad: root anchored in the bass octave, the remaining
 * tones folded as close as possible to `center` so successive chords move by
 * small steps instead of leaping in parallel.
 */
export function voiceChord(c: Chord, center = 62): number[] {
  const bass = 36 + mod12(c.root);
  const upper = QUALITIES[c.quality].tones.map((t) => {
    const pc = mod12(c.root + t);
    let n = center - 6 + mod12(pc - (center - 6));
    if (n > center + 5) n -= 12;
    return n;
  });
  const set = Array.from(new Set(upper)).sort((a, b) => a - b);
  return [bass < 40 ? bass + 12 : bass, ...set];
}

/** The lanes of the melody ladder, low to high. */
export function buildLadder(
  keyRoot: number,
  scale: ScaleId,
  snap: SnapMode,
  chord: Chord | null,
  octaveShift = 0,
): number[] {
  // The key root nearest the middle of the keyboard (G3…F♯4), then shifted.
  const base = 55 + mod12(keyRoot - 55) + 12 * octaveShift;
  if (snap === "chromatic") return Array.from({ length: 13 }, (_, i) => base + i);

  let pcs: number[];
  if (snap === "chord" && chord) pcs = chordPitchClasses(chord);
  else pcs = SCALES[scale].steps.map((s) => mod12(keyRoot + s));

  const want = pcs.length <= 4 ? 10 : pcs.length <= 5 ? 11 : 15;
  const out: number[] = [];
  for (let n = base; out.length < want && n < base + 40; n++) {
    if (pcs.includes(mod12(n))) out.push(n);
  }
  return out;
}

/** A diatonic third above `midi` — two scale steps up, staying in key. */
export function harmonyAbove(midi: number, keyRoot: number, scale: ScaleId): number {
  const pcs = SCALES[scale].steps.map((s) => mod12(keyRoot + s));
  let steps = 0;
  for (let n = midi + 1; n < midi + 13; n++) {
    if (pcs.includes(mod12(n))) steps++;
    if (steps === 2) return n;
  }
  return midi + 4;
}

export interface ProgressionPreset {
  id: string;
  name: string;
  scale: ScaleId;
  /** [semitones above the key root, quality] */
  chords: [number, Quality][];
}

export const PROGRESSIONS: ProgressionPreset[] = [
  { id: "dusk", name: "Dusk", scale: "minor", chords: [[0, "min9"], [8, "maj7"], [3, "maj7"], [10, "add9"]] },
  { id: "axis", name: "Axis", scale: "major", chords: [[0, "maj"], [7, "maj"], [9, "min"], [5, "maj"]] },
  { id: "neon", name: "Neon", scale: "major", chords: [[5, "maj7"], [7, "7"], [4, "min7"], [9, "min7"]] },
  { id: "velvet", name: "Velvet", scale: "major", chords: [[2, "min7"], [7, "7"], [0, "maj7"], [9, "min7"]] },
  { id: "ember", name: "Ember", scale: "phrygian", chords: [[0, "min"], [10, "maj"], [8, "maj"], [7, "7"]] },
  { id: "halo", name: "Halo", scale: "lydian", chords: [[0, "maj9"], [2, "maj"], [9, "min7"], [7, "add9"]] },
  { id: "dust", name: "Dust", scale: "dorian", chords: [[0, "min7"], [5, "7"], [0, "min7"], [10, "maj7"]] },
  { id: "blue", name: "Blue", scale: "blues", chords: [[0, "7"], [5, "7"], [0, "7"], [7, "7"]] },
];

export function applyPreset(p: ProgressionPreset, keyRoot: number): Chord[] {
  return p.chords.map(([off, quality]) => ({ root: mod12(keyRoot + off), quality }));
}

export function transposeChords(chords: Chord[], delta: number): Chord[] {
  return chords.map((c) => ({ ...c, root: mod12(c.root + delta) }));
}

/** A stable hue per pitch class, walking the circle of fifths so neighbours harmonise. */
export function pitchHue(pc: number): number {
  return (mod12(pc * 7) * 30 + 28) % 360;
}
