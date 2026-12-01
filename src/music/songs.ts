import type { LoopEvent } from "../audio/looper";
import type { Quality, ScaleId } from "./theory";

/**
 * Example songs. Each is stored as a performance — a melody plus a chord
 * change every half bar — and loaded into the looper, so it follows the
 * tempo and sound you pick and you can play over it.
 *
 * Apart from the original "First Light", every tune here is in the public
 * domain.
 */
export interface Song {
  id: string;
  name: string;
  by: string;
  keyRoot: number;
  scale: ScaleId;
  /** The four chord pads: [root pitch class, quality]. */
  chords: [number, Quality][];
  /** Which pad sounds in each half bar. */
  prog: number[];
  grooveId: string;
  bpm: number;
  /** `E5:4` = E5 for four sixteenths, `R:2` = rest. Bar lines are decoration. */
  tune: string;
}

export const SONGS: Song[] = [
  {
    id: "ode",
    name: "Ode to Joy",
    by: "Beethoven · 1824",
    keyRoot: 0,
    scale: "major",
    chords: [[0, "maj"], [7, "maj"], [5, "maj"], [9, "min"]],
    prog: [0, 0, 1, 1, 0, 0, 1, 1, 0, 0, 1, 1, 0, 0, 1, 0],
    grooveId: "boombap",
    bpm: 104,
    tune: `E5:4 E5:4 F5:4 G5:4 | G5:4 F5:4 E5:4 D5:4 | C5:4 C5:4 D5:4 E5:4 | E5:6 D5:2 D5:8 |
           E5:4 E5:4 F5:4 G5:4 | G5:4 F5:4 E5:4 D5:4 | C5:4 C5:4 D5:4 E5:4 | D5:6 C5:2 C5:8`,
  },
  {
    id: "canon",
    name: "Canon in D",
    by: "Pachelbel · c. 1680",
    keyRoot: 2,
    scale: "major",
    chords: [[2, "maj"], [9, "maj"], [11, "min"], [7, "maj"]],
    prog: [0, 1, 2, 0, 3, 0, 3, 1, 0, 1, 2, 0, 3, 0, 3, 1, 0, 1, 2, 0, 3, 0, 3, 1],
    grooveId: "drift",
    bpm: 92,
    tune: `F#5:8 E5:8 | D5:8 C#5:8 | B4:8 A4:8 | B4:8 C#5:8 |
           D5:8 C#5:8 | B4:8 A4:8 | G4:8 F#4:8 | G4:8 E4:8 |
           D5:4 F#5:4 A5:4 G5:4 | F#5:4 D5:4 F#5:4 E5:4 | D5:4 B4:4 D5:4 A4:4 | G4:4 B4:4 A4:4 G4:4`,
  },
  {
    id: "korobeiniki",
    name: "Korobeiniki",
    by: "Russian folk song · 1861 — the falling-blocks tune",
    keyRoot: 9,
    scale: "harmonic",
    chords: [[9, "min"], [4, "7"], [2, "min"], [0, "maj"]],
    prog: [1, 1, 0, 0, 1, 1, 0, 0, 2, 2, 3, 3, 1, 1, 0, 0],
    grooveId: "pulse",
    bpm: 138,
    tune: `E5:4 B4:2 C5:2 D5:4 C5:2 B4:2 | A4:4 A4:2 C5:2 E5:4 D5:2 C5:2 | B4:6 C5:2 D5:4 E5:4 | C5:4 A4:4 A4:8 |
           R:2 D5:4 F5:2 A5:4 G5:2 F5:2 | E5:6 C5:2 E5:4 D5:2 C5:2 | B4:4 B4:2 C5:2 D5:4 E5:4 | C5:4 A4:4 A4:8`,
  },
  {
    id: "mountain-king",
    name: "In the Hall of the Mountain King",
    by: "Grieg · 1875",
    keyRoot: 11,
    scale: "minor",
    chords: [[11, "min"], [1, "maj"], [0, "maj"], [2, "maj"]],
    prog: [0, 0, 1, 2, 0, 0, 3, 3],
    grooveId: "boombap",
    bpm: 112,
    tune: `B4:2 C#5:2 D5:2 E5:2 F#5:2 D5:2 F#5:4 | F5:2 C#5:2 F5:4 E5:2 C5:2 E5:4 |
           B4:2 C#5:2 D5:2 E5:2 F#5:2 D5:2 F#5:2 B5:2 | A5:2 F#5:2 D5:2 F#5:2 A5:8`,
  },
  {
    id: "can-can",
    name: "Can-Can",
    by: "Offenbach · 1858",
    keyRoot: 0,
    scale: "major",
    chords: [[0, "maj"], [7, "7"], [5, "maj"], [9, "min"]],
    prog: [0, 1, 0, 0, 1, 1, 0, 1],
    grooveId: "pulse",
    bpm: 150,
    tune: `C5:8 D5:2 F5:2 E5:2 D5:2 | G5:4 G5:4 G5:2 A5:2 E5:2 F5:2 |
           D5:4 D5:4 D5:2 F5:2 E5:2 D5:2 | C5:2 C6:2 B5:2 A5:2 G5:2 F5:2 E5:2 D5:2`,
  },
  {
    id: "swan-lake",
    name: "Swan Lake",
    by: "Tchaikovsky · 1876",
    keyRoot: 11,
    scale: "minor",
    chords: [[11, "min"], [7, "maj"], [4, "min"], [6, "7"]],
    prog: [0, 0, 0, 0, 0, 1, 0, 0],
    grooveId: "lofi",
    bpm: 84,
    tune: `F#5:8 B4:2 C#5:2 D5:2 E5:2 | F#5:6 D5:2 F#5:6 D5:2 |
           F#5:6 B4:2 D5:2 B4:2 G4:2 D5:2 | B4:12 R:4`,
  },
  {
    id: "first-light",
    name: "First Light",
    by: "A Plexus original",
    keyRoot: 9,
    scale: "minor",
    chords: [[9, "min9"], [5, "maj7"], [0, "maj7"], [7, "add9"]],
    prog: [0, 0, 1, 1, 2, 2, 3, 3],
    grooveId: "drift",
    bpm: 96,
    tune: `E5:3 R:1 C5:2 B4:2 A4:4 R:2 G4:2 | A4:3 R:1 C5:2 E5:2 D5:4 R:2 C5:2 |
           E5:3 R:1 G5:2 E5:2 D5:2 C5:4 R:2 | B4:3 R:1 D5:2 B4:2 A4:6 R:2`,
  },
];

const SEMITONE: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

/** Length of a song in sixteenths. */
export const songSteps = (song: Song): number => song.prog.length * 8;

/** Turn a song into looper layers: one of melody notes, one of chord holds. */
export function songLayers(song: Song): LoopEvent[][] {
  const lead: LoopEvent[] = [];
  let at = 0;
  for (const token of song.tune.split(/\s+/)) {
    if (!token || token === "|") continue;
    const m = /^(R|[A-G])([#b]?)(\d?):(\d+)$/.exec(token);
    if (!m) throw new Error(`Bad note "${token}" in ${song.id}`);
    const dur = Number(m[4]);
    if (m[1] !== "R") {
      const acc = m[2] === "#" ? 1 : m[2] === "b" ? -1 : 0;
      const midi = 12 * (Number(m[3]) + 1) + SEMITONE[m[1]!]! + acc;
      // A hair short of the full length, so repeated notes re-articulate.
      lead.push({ kind: "lead", start: at, dur: Math.max(0.5, dur - 0.25), midi });
    }
    at += dur;
  }
  const chords: LoopEvent[] = song.prog.map((slot, i) => ({ kind: "chord", start: i * 8, dur: 8, slot }));
  return [lead, chords];
}

/** Where the melody ends, in sixteenths — it must fill the song exactly. */
export function tuneSteps(song: Song): number {
  return song.tune
    .split(/\s+/)
    .filter((t) => t && t !== "|")
    .reduce((n, t) => n + Number(t.split(":")[1]), 0);
}
