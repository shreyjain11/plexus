import { describe, expect, it } from "vitest";
import {
  PROGRESSIONS,
  SCALES,
  applyPreset,
  buildLadder,
  chordName,
  chordPitchClasses,
  harmonyAbove,
  mod12,
  roman,
  transposeChords,
  voiceChord,
} from "../src/music/theory";

describe("ladder", () => {
  it("only contains notes of the key, ascending, starting on the root", () => {
    for (const scale of Object.keys(SCALES) as (keyof typeof SCALES)[]) {
      for (let key = 0; key < 12; key++) {
        const lad = buildLadder(key, scale, "scale", null);
        const pcs = SCALES[scale].steps.map((s) => mod12(key + s));
        expect(mod12(lad[0]!)).toBe(key);
        expect(lad.every((n) => pcs.includes(mod12(n)))).toBe(true);
        expect(lad.every((n, i) => i === 0 || n > lad[i - 1]!)).toBe(true);
      }
    }
  });

  it("stays in a playable register and shifts by octaves", () => {
    const a = buildLadder(9, "minor", "scale", null);
    expect(a[0]).toBeGreaterThanOrEqual(55);
    expect(a[0]).toBeLessThan(67);
    expect(buildLadder(9, "minor", "scale", null, 1)[0]).toBe(a[0]! + 12);
  });

  it("chord snap narrows the lanes to chord tones", () => {
    const chord = { root: 0, quality: "maj7" as const };
    const lad = buildLadder(0, "major", "chord", chord);
    expect(lad.every((n) => chordPitchClasses(chord).includes(mod12(n)))).toBe(true);
  });
});

describe("chords", () => {
  it("names and numbers chords", () => {
    expect(chordName({ root: 9, quality: "min9" })).toBe("Am9");
    expect(roman({ root: 9, quality: "min" }, 0)).toBe("vi");
    expect(roman({ root: 7, quality: "7" }, 0)).toBe("V");
  });

  it("voices every tone with the root in the bass and small leaps between chords", () => {
    const chords = applyPreset(PROGRESSIONS[1]!, 0);
    const voiced = chords.map((c) => voiceChord(c));
    voiced.forEach((v, i) => {
      expect(mod12(v[0]!)).toBe(chords[i]!.root);
      expect(new Set(v.map(mod12))).toEqual(new Set(chordPitchClasses(chords[i]!)));
      for (const n of v.slice(1)) expect(Math.abs(n - 62)).toBeLessThanOrEqual(6);
    });
  });

  it("transposes with the key", () => {
    expect(transposeChords([{ root: 11, quality: "maj" }], 2)[0]!.root).toBe(1);
  });

  it("harmonises a diatonic third above", () => {
    expect(harmonyAbove(60, 0, "major")).toBe(64); // C → E
    expect(harmonyAbove(62, 0, "major")).toBe(65); // D → F
  });
});
