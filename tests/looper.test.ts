import { describe, expect, it } from "vitest";
import { Looper } from "../src/audio/looper";

function recordOnePass(l: Looper, play: (l: Looper) => void): void {
  l.arm();
  l.onStep(0);
  play(l);
  l.onStep(l.length);
}

describe("looper", () => {
  it("waits for the bar line, records one pass, then plays", () => {
    const l = new Looper(1, 16);
    l.arm();
    expect(l.state).toBe("armed");
    l.onStep(5);
    expect(l.state).toBe("armed");
    l.onStep(16);
    expect(l.state).toBe("recording");
    l.noteStart("a", "lead", 60, 18);
    l.noteEnd("a", 20);
    l.onStep(32);
    expect(l.state).toBe("playing");
    expect(l.eventsAt(34)).toEqual([{ kind: "lead", start: 2, dur: 2, midi: 60 }]);
  });

  it("pulls timing toward the grid and closes held notes at the loop end", () => {
    const l = new Looper(1, 16);
    recordOnePass(l, (x) => {
      x.noteStart("a", "lead", 64, 3.8);
      x.noteEnd("a", 5);
      x.noteStart("held", "chord", 2, 12);
    });
    const [lead] = l.eventsAt(3); // scheduled late inside step 3, a hair before beat 4
    expect(lead!.start).toBeCloseTo(3.95);
    const [held] = l.eventsAt(12);
    expect(held).toEqual({ kind: "chord", start: 12, dur: 4, slot: 2 });
  });

  it("overdubs in layers and undoes them one at a time", () => {
    const l = new Looper(1, 16);
    for (const midi of [60, 67]) {
      recordOnePass(l, (x) => {
        x.noteStart("a", "lead", midi, 0);
        x.noteEnd("a", 1);
      });
    }
    expect(l.eventsAt(0)).toHaveLength(2);
    l.undo();
    expect(l.eventsAt(0)).toHaveLength(1);
    l.undo();
    expect(l.state).toBe("idle");
  });

  it("ignores input when not recording and discards an empty take", () => {
    const l = new Looper(1, 16);
    l.noteStart("a", "lead", 60, 0);
    l.noteEnd("a", 1);
    recordOnePass(l, () => {});
    expect(l.layers).toHaveLength(0);
    expect(l.state).toBe("idle");
  });
});
