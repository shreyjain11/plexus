import { STEPS } from "./patterns";

/**
 * Lookahead step sequencer. A timer wakes often and schedules every sixteenth
 * that falls inside the horizon against the audio clock, so timing never
 * depends on timer jitter or frame rate.
 */
export class Transport {
  bpm = 100;
  swing = 0;
  playing = false;
  /** Global step counter since the last start. */
  step = 0;

  private nextTime = 0;
  private lastStepTime = 0;
  private timer: number | null = null;
  /** Steps already scheduled but not yet heard, for the UI playhead. */
  private pending: { step: number; time: number }[] = [];
  private audible = -1;

  constructor(
    private readonly clock: () => number,
    private readonly onStep: (step: number, time: number, stepDur: number) => void,
  ) {}

  get stepDur(): number {
    return 60 / this.bpm / 4;
  }

  start(): void {
    if (this.playing) return;
    this.playing = true;
    this.step = 0;
    this.pending = [];
    this.audible = -1;
    this.nextTime = this.clock() + 0.06;
    this.lastStepTime = this.nextTime;
    this.tick();
    this.timer = window.setInterval(() => this.tick(), 25);
  }

  stop(): void {
    this.playing = false;
    if (this.timer !== null) clearInterval(this.timer);
    this.timer = null;
    this.pending = [];
    this.audible = -1;
  }

  private tick(): void {
    if (!this.playing) return;
    // A hidden tab throttles timers to ~1 Hz; schedule further ahead there.
    const horizon = document.hidden ? 1.4 : 0.14;
    const now = this.clock();
    if (this.nextTime < now - 0.25) this.nextTime = now + 0.02; // recovered from a stall
    while (this.nextTime < now + horizon) {
      const dur = this.stepDur;
      const swung = this.step % 2 === 1 ? this.nextTime + dur * this.swing : this.nextTime;
      this.onStep(this.step, swung, dur);
      this.pending.push({ step: this.step, time: swung });
      this.lastStepTime = this.nextTime;
      this.nextTime += dur;
      this.step++;
    }
  }

  /** The step currently sounding (−1 when stopped). */
  audibleStep(): number {
    const now = this.clock();
    while (this.pending.length && this.pending[0]!.time <= now) {
      this.audible = this.pending.shift()!.step;
    }
    return this.playing ? this.audible : -1;
  }

  /** Fractional global step position at audio time `t` (unswung). */
  positionAt(t: number): number {
    return this.step - 1 + (t - this.lastStepTime) / this.stepDur;
  }

  /** Audio time of the next bar line. */
  get stepInBar(): number {
    return this.step % STEPS;
  }
}
