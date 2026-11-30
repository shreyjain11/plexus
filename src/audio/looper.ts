/**
 * A bar-locked performance looper. It stores what was *played* (notes and
 * chord holds, in sixteenth-note positions), not audio — so loops follow the
 * tempo, the patch and the key when you change them.
 */
export type LoopEvent =
  | { kind: "lead"; start: number; dur: number; midi: number }
  | { kind: "chord"; start: number; dur: number; slot: number };

export type LoopState = "idle" | "armed" | "recording" | "playing";

export class Looper {
  layers: LoopEvent[][] = [];
  state: LoopState = "idle";
  /** Loop length in sixteenths. */
  length: number;
  quantize = true;

  private take: LoopEvent[] = [];
  private open = new Map<string, { kind: "lead" | "chord"; start: number; value: number }>();

  constructor(bars = 4, stepsPerBar = 16) {
    this.length = bars * stepsPerBar;
  }

  arm(): void {
    if (this.state === "idle" || this.state === "playing") this.state = "armed";
    else if (this.state === "armed") this.state = this.layers.length ? "playing" : "idle";
    else if (this.state === "recording") this.finish();
  }

  /** Called by the transport on every step; flips state on loop boundaries. */
  onStep(globalStep: number): void {
    if (globalStep % this.length !== 0) return;
    if (this.state === "armed") {
      this.state = "recording";
      this.take = [];
      this.open.clear();
    } else if (this.state === "recording") {
      this.finish();
    }
  }

  private finish(): void {
    for (const key of Array.from(this.open.keys())) this.noteEnd(key, 0, true);
    if (this.take.length) this.layers.push(this.take);
    this.take = [];
    this.state = this.layers.length ? "playing" : "idle";
  }

  private q(pos: number): number {
    const p = ((pos % this.length) + this.length) % this.length;
    if (!this.quantize) return p;
    // Pull most of the way to the grid: tight, but not robotic.
    const snapped = Math.round(p);
    return (snapped + (p - snapped) * 0.25 + this.length) % this.length;
  }

  noteStart(key: string, kind: "lead" | "chord", value: number, pos: number): void {
    if (this.state !== "recording") return;
    this.open.set(key, { kind, start: this.q(pos), value });
  }

  noteEnd(key: string, pos: number, atLoopEnd = false): void {
    const o = this.open.get(key);
    if (!o) return;
    this.open.delete(key);
    const endPos = atLoopEnd ? this.length : ((pos % this.length) + this.length) % this.length;
    let dur = endPos - o.start;
    if (dur <= 0) dur += this.length;
    dur = Math.max(0.25, Math.min(dur, this.length - o.start));
    if (o.kind === "lead") this.take.push({ kind: "lead", start: o.start, dur, midi: o.value });
    else this.take.push({ kind: "chord", start: o.start, dur, slot: o.value });
  }

  /** Every recorded event that begins inside loop step `step`. */
  eventsAt(globalStep: number): LoopEvent[] {
    if (this.state === "idle" || !this.layers.length) return [];
    const s = globalStep % this.length;
    const out: LoopEvent[] = [];
    for (const layer of this.layers) {
      for (const e of layer) if (Math.floor(e.start) === s) out.push(e);
    }
    return out;
  }

  undo(): void {
    this.layers.pop();
    if (!this.layers.length && this.state === "playing") this.state = "idle";
  }

  clear(): void {
    this.layers = [];
    this.take = [];
    this.open.clear();
    this.state = "idle";
  }
}
