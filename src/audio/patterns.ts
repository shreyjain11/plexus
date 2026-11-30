import type { DrumVoice } from "./engine";

export const STEPS = 16;

export type Grid = Record<DrumVoice, boolean[]>;

export interface Groove {
  id: string;
  name: string;
  bpm: number;
  /** 0…0.5 — how late the off-sixteenths land. */
  swing: number;
  grid: Grid;
  /** Bass per step: null = rest, number = semitones above the chord root. */
  bass: (number | null)[];
}

const row = (s: string): boolean[] => Array.from({ length: STEPS }, (_, i) => s[i] === "x");
const line = (s: string): (number | null)[] =>
  Array.from({ length: STEPS }, (_, i) => {
    const c = s[i] ?? ".";
    return c === "." ? null : c === "o" ? 12 : c === "5" ? 7 : c === "7" ? 10 : 0;
  });

function groove(
  id: string,
  name: string,
  bpm: number,
  swing: number,
  rows: [string, string, string, string, string, string],
  bass: string,
): Groove {
  return {
    id,
    name,
    bpm,
    swing,
    grid: {
      kick: row(rows[0]),
      snare: row(rows[1]),
      hat: row(rows[2]),
      open: row(rows[3]),
      clap: row(rows[4]),
      perc: row(rows[5]),
    },
    bass: line(bass),
  };
}

export const GROOVES: Groove[] = [
  groove("drift", "Drift", 96, 0.14, [
    "x......x..x.....",
    "....x.......x...",
    "x.x.x.x.x.x.x.x.",
    "..............x.",
    "................",
    ".......x.....x..",
  ], "x......x..x...5."),
  groove("pulse", "Pulse", 122, 0, [
    "x...x...x...x...",
    "................",
    "..x...x...x...x.",
    "..x...x...x...x.",
    "....x.......x...",
    "...x......x.....",
  ], "x.xo..x.x.xo..x5"),
  groove("boombap", "Boom bap", 88, 0.2, [
    "x.....x...x.....",
    "....x.......x...",
    "x.x.x.x.x.x.x.x.",
    "................",
    "............x...",
    ".........x......",
  ], "x.....x...x..5.."),
  groove("lofi", "Lo-fi", 78, 0.24, [
    "x.........x..x..",
    "....x.......x...",
    "x.xxx.x.x.xxx.x.",
    "................",
    "................",
    "......x.......x.",
  ], "x.........x..x.5"),
  groove("bossa", "Bossa", 108, 0, [
    "x..x..x.x..x..x.",
    "................",
    "x.x.x.x.x.x.x.x.",
    "................",
    "................",
    "x..x..x...x.x...",
  ], "x..5..x.x..5..x."),
  groove("funk", "Funk", 104, 0.1, [
    "x..x......x..x..",
    "....x..x.x..x...",
    "xxxxxxxxxxxxxxxx",
    "......x.......x.",
    "....x.......x...",
    "................",
  ], "x..x..o...x.7xo."),
  groove("trap", "Trap", 140, 0, [
    "x.......x.x.....",
    "........x.......",
    "x.x.x.xxx.x.xxxx",
    "......x.........",
    "........x.......",
    "...x.........x..",
  ], "x.......x.x....."),
  groove("garage", "Garage", 132, 0.18, [
    "x.........x.....",
    "....x.......x...",
    "..x...x...x...x.",
    ".x.....x.....x..",
    "....x.......x...",
    ".....x.....x....",
  ], "x..x......x.o.5."),
];

export function cloneGrid(g: Grid): Grid {
  return {
    kick: [...g.kick],
    snare: [...g.snare],
    hat: [...g.hat],
    open: [...g.open],
    clap: [...g.clap],
    perc: [...g.perc],
  };
}
