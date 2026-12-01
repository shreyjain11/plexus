import { describe, expect, it } from "vitest";
import { GROOVES } from "../src/audio/patterns";
import { SONGS, songLayers, songSteps, tuneSteps } from "../src/music/songs";

describe("songs", () => {
  it.each(SONGS.map((s) => [s.id, s] as const))("%s is well formed", (_id, song) => {
    expect(song.chords).toHaveLength(4);
    expect(song.prog.length % 2).toBe(0);
    expect(song.prog.every((p) => p >= 0 && p < 4)).toBe(true);
    expect(GROOVES.some((g) => g.id === song.grooveId)).toBe(true);
    // The melody fills the bars exactly, so the loop comes round cleanly.
    expect(tuneSteps(song)).toBe(songSteps(song));
    const [lead, chords] = songLayers(song);
    expect(lead!.length).toBeGreaterThan(8);
    expect(chords).toHaveLength(song.prog.length);
    for (const e of lead!) {
      expect(e.kind).toBe("lead");
      if (e.kind === "lead") {
        expect(e.midi).toBeGreaterThanOrEqual(60);
        expect(e.midi).toBeLessThanOrEqual(88);
      }
      expect(e.start + e.dur).toBeLessThanOrEqual(songSteps(song));
    }
  });

  it("reads sharps and octaves", () => {
    const [lead] = songLayers({ ...SONGS[0]!, prog: [0, 0], tune: "C4:4 F#5:4 Bb4:8" });
    expect(lead!.map((e) => (e.kind === "lead" ? e.midi : -1))).toEqual([60, 78, 70]);
  });
});
