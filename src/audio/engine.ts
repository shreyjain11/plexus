import { midiToFreq } from "../music/theory";

/**
 * The Plexus sound engine. Everything is synthesized live with Web Audio —
 * there are no samples to download. Every public method takes an audio-clock
 * time so the transport can schedule ahead while hands play "now".
 */

interface Layer {
  type: OscillatorType;
  /** Cents; ±1200 moves an octave. */
  detune: number;
  gain: number;
}

export interface LeadPatch {
  id: string;
  name: string;
  layers: Layer[];
  fm?: { ratio: number; index: number; decay: number };
  attack: number;
  decay: number;
  sustain: number;
  release: number;
  filter: { base: number; env: number; decay: number; q: number };
  /** Peak vibrato depth in cents at full expression. */
  vibrato: number;
  level: number;
}

export const LEAD_PATCHES: LeadPatch[] = [
  {
    id: "glass",
    name: "Glass",
    layers: [
      { type: "sine", detune: 0, gain: 1 },
      { type: "sine", detune: 1200, gain: 0.18 },
    ],
    fm: { ratio: 3, index: 2.4, decay: 0.5 },
    attack: 0.004,
    decay: 0.9,
    sustain: 0.35,
    release: 0.6,
    filter: { base: 9000, env: 0, decay: 0.2, q: 0.3 },
    vibrato: 14,
    level: 0.95,
  },
  {
    id: "analog",
    name: "Analog",
    layers: [
      { type: "sawtooth", detune: -8, gain: 0.6 },
      { type: "sawtooth", detune: 9, gain: 0.6 },
    ],
    attack: 0.012,
    decay: 0.35,
    sustain: 0.7,
    release: 0.28,
    filter: { base: 1500, env: 3800, decay: 0.32, q: 4 },
    vibrato: 26,
    level: 0.75,
  },
  {
    id: "reed",
    name: "Reed",
    layers: [
      { type: "square", detune: 0, gain: 0.42 },
      { type: "triangle", detune: 4, gain: 0.7 },
    ],
    attack: 0.045,
    decay: 0.3,
    sustain: 0.85,
    release: 0.2,
    filter: { base: 2200, env: 900, decay: 0.4, q: 1.4 },
    vibrato: 34,
    level: 0.8,
  },
  {
    id: "pluck",
    name: "Pluck",
    layers: [
      { type: "sawtooth", detune: 0, gain: 0.8 },
      { type: "square", detune: -1200, gain: 0.25 },
    ],
    attack: 0.002,
    decay: 0.22,
    sustain: 0.0001,
    release: 0.22,
    filter: { base: 500, env: 6500, decay: 0.16, q: 2.5 },
    vibrato: 8,
    level: 1,
  },
  {
    id: "chip",
    name: "Chip",
    layers: [{ type: "square", detune: 0, gain: 0.55 }],
    attack: 0.001,
    decay: 0.1,
    sustain: 0.75,
    release: 0.06,
    filter: { base: 12000, env: 0, decay: 0.1, q: 0.2 },
    vibrato: 18,
    level: 0.6,
  },
  {
    id: "whistle",
    name: "Whistle",
    layers: [
      { type: "sine", detune: 0, gain: 1 },
      { type: "triangle", detune: 3, gain: 0.2 },
    ],
    attack: 0.06,
    decay: 0.2,
    sustain: 0.9,
    release: 0.35,
    filter: { base: 6000, env: 0, decay: 0.2, q: 0.4 },
    vibrato: 42,
    level: 0.9,
  },
];

export interface PadPatch {
  id: string;
  name: string;
  layers: Layer[];
  attack: number;
  release: number;
  level: number;
}

export const PAD_PATCHES: PadPatch[] = [
  {
    id: "warm",
    name: "Warm",
    layers: [
      { type: "sawtooth", detune: -7, gain: 0.5 },
      { type: "sawtooth", detune: 7, gain: 0.5 },
      { type: "triangle", detune: 0, gain: 0.5 },
    ],
    attack: 0.18,
    release: 0.7,
    level: 1,
  },
  {
    id: "strings",
    name: "Strings",
    layers: [
      { type: "sawtooth", detune: -13, gain: 0.5 },
      { type: "sawtooth", detune: 12, gain: 0.5 },
      { type: "sawtooth", detune: 1200, gain: 0.16 },
    ],
    attack: 0.45,
    release: 1.2,
    level: 0.95,
  },
  {
    id: "organ",
    name: "Organ",
    layers: [
      { type: "sine", detune: 0, gain: 0.9 },
      { type: "sine", detune: 1200, gain: 0.5 },
      { type: "sine", detune: 1902, gain: 0.28 },
    ],
    attack: 0.012,
    release: 0.12,
    level: 1.25,
  },
  {
    id: "choir",
    name: "Haze",
    layers: [
      { type: "triangle", detune: -5, gain: 0.8 },
      { type: "triangle", detune: 6, gain: 0.8 },
      { type: "sine", detune: 1200, gain: 0.3 },
    ],
    attack: 0.7,
    release: 1.8,
    level: 1.3,
  },
];

export type DrumVoice = "kick" | "snare" | "hat" | "open" | "clap" | "perc";
export const DRUM_VOICES: DrumVoice[] = ["kick", "snare", "hat", "open", "clap", "perc"];

interface Voice {
  oscs: OscillatorNode[];
  vca: GainNode;
  midi: number;
  release: number;
}

interface PadVoice {
  oscs: OscillatorNode[];
  vca: GainNode;
  release: number;
}

function softClipCurve(): Float32Array<ArrayBuffer> {
  const n = 1024;
  const curve = new Float32Array(new ArrayBuffer(n * 4));
  const k = Math.tanh(1.6);
  for (let i = 0; i < n; i++) {
    const x = (i / (n - 1)) * 2 - 1;
    curve[i] = Math.tanh(x * 1.6) / k;
  }
  return curve;
}

function hold(param: AudioParam, t: number): void {
  if (typeof param.cancelAndHoldAtTime === "function") {
    param.cancelAndHoldAtTime(t);
  } else {
    param.cancelScheduledValues(t);
    param.setValueAtTime(param.value, t);
  }
}

export class Engine {
  ctx: AudioContext | null = null;
  analyser: AnalyserNode | null = null;

  leadPatch: LeadPatch = LEAD_PATCHES[0]!;
  padPatch: PadPatch = PAD_PATCHES[0]!;

  private sum!: GainNode;
  private master!: GainNode;
  private leadBus!: GainNode;
  private leadTone!: BiquadFilterNode;
  private padBus!: GainNode;
  private padFilter!: BiquadFilterNode;
  private padDuck!: GainNode;
  private keysBus!: GainNode;
  private drumBus!: GainNode;
  private bassBus!: GainNode;
  private delay!: DelayNode;
  private delayReturn!: GainNode;
  private reverbReturn!: GainNode;
  private vibGain!: GainNode;
  private noise!: AudioBuffer;
  private recDest: MediaStreamAudioDestinationNode | null = null;
  private recorder: MediaRecorder | null = null;

  private live = new Map<string, Voice>();
  private pad: PadVoice[] = [];
  private padKey = "";
  private expression = 0.6;
  private space = 0.35;
  private spaceMod = 0;
  private wave = new Float32Array(new ArrayBuffer(1024 * 4));

  get running(): boolean {
    return this.ctx?.state === "running";
  }

  get now(): number {
    return this.ctx ? this.ctx.currentTime : 0;
  }

  /** Must be called from a user gesture the first time (autoplay policy). */
  async start(): Promise<void> {
    if (!this.ctx) this.build();
    if (this.ctx!.state !== "running") {
      try {
        await this.ctx!.resume();
      } catch {
        /* resumed on the next gesture */
      }
    }
  }

  private build(): void {
    const Ctor: typeof AudioContext =
      window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new Ctor({ latencyHint: "interactive" });
    this.ctx = ctx;

    // Master: sum → soft clip → glue compressor → volume → out.
    this.sum = ctx.createGain();
    const shaper = ctx.createWaveShaper();
    shaper.curve = softClipCurve();
    shaper.oversample = "2x";
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -16;
    comp.knee.value = 12;
    comp.ratio.value = 3.5;
    comp.attack.value = 0.006;
    comp.release.value = 0.18;
    this.master = ctx.createGain();
    this.master.gain.value = 0.85;
    this.analyser = ctx.createAnalyser();
    this.analyser.fftSize = 2048;
    this.analyser.smoothingTimeConstant = 0.78;
    this.sum.connect(shaper).connect(comp).connect(this.master);
    this.master.connect(ctx.destination);
    this.master.connect(this.analyser);

    // Shared noise for drums + reverb.
    const len = ctx.sampleRate * 2;
    this.noise = ctx.createBuffer(1, len, ctx.sampleRate);
    const nd = this.noise.getChannelData(0);
    for (let i = 0; i < len; i++) nd[i] = Math.random() * 2 - 1;

    // Tempo echo.
    this.delay = ctx.createDelay(1.5);
    this.delay.delayTime.value = 0.4;
    const fb = ctx.createGain();
    fb.gain.value = 0.38;
    const fbTone = ctx.createBiquadFilter();
    fbTone.type = "lowpass";
    fbTone.frequency.value = 2600;
    const delayIn = ctx.createGain();
    this.delayReturn = ctx.createGain();
    this.delayReturn.gain.value = 0.3;
    delayIn.connect(this.delay);
    this.delay.connect(fbTone).connect(fb).connect(this.delay);
    this.delay.connect(this.delayReturn).connect(this.sum);

    // Reverb: a generated stereo impulse, no file.
    const irLen = Math.floor(ctx.sampleRate * 2.8);
    const ir = ctx.createBuffer(2, irLen, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = ir.getChannelData(ch);
      for (let i = 0; i < irLen; i++) {
        const x = i / irLen;
        d[i] = (Math.random() * 2 - 1) * Math.pow(1 - x, 2.6) * (i < 400 ? i / 400 : 1);
      }
    }
    const reverbIn = ctx.createGain();
    const conv = ctx.createConvolver();
    conv.buffer = ir;
    const revTone = ctx.createBiquadFilter();
    revTone.type = "highpass";
    revTone.frequency.value = 220;
    this.reverbReturn = ctx.createGain();
    this.reverbReturn.gain.value = 0.4;
    reverbIn.connect(revTone).connect(conv).connect(this.reverbReturn).connect(this.sum);
    this.delayReturn.connect(reverbIn);

    const send = (from: AudioNode, to: AudioNode, amount: number) => {
      const g = ctx.createGain();
      g.gain.value = amount;
      from.connect(g).connect(to);
    };

    // Lead: voices → bus → expression filter.
    this.leadBus = ctx.createGain();
    this.leadBus.gain.value = 0.26;
    this.leadTone = ctx.createBiquadFilter();
    this.leadTone.type = "lowpass";
    this.leadTone.Q.value = 0.9;
    this.leadBus.connect(this.leadTone).connect(this.sum);
    send(this.leadTone, delayIn, 0.55);
    send(this.leadTone, reverbIn, 0.4);

    // One shared vibrato LFO, depth driven by expression.
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 5.4;
    this.vibGain = ctx.createGain();
    this.vibGain.gain.value = 0;
    lfo.connect(this.vibGain);
    lfo.start();

    // Pad: voices → bus → hand-controlled filter → kick duck.
    this.padBus = ctx.createGain();
    this.padBus.gain.value = 0.085;
    this.padFilter = ctx.createBiquadFilter();
    this.padFilter.type = "lowpass";
    this.padFilter.Q.value = 1.1;
    this.padDuck = ctx.createGain();
    this.padBus.connect(this.padFilter).connect(this.padDuck).connect(this.sum);
    send(this.padDuck, reverbIn, 0.6);

    // Arp / keys.
    this.keysBus = ctx.createGain();
    this.keysBus.gain.value = 0.2;
    this.keysBus.connect(this.sum);
    send(this.keysBus, delayIn, 0.5);
    send(this.keysBus, reverbIn, 0.35);

    this.bassBus = ctx.createGain();
    this.bassBus.gain.value = 0.42;
    this.bassBus.connect(this.sum);

    this.drumBus = ctx.createGain();
    this.drumBus.gain.value = 0.8;
    this.drumBus.connect(this.sum);
    send(this.drumBus, reverbIn, 0.07);

    this.setExpression(this.expression);
    this.setPadOpen(0.55);
  }

  // ---------------------------------------------------------------- params

  setVolume(v: number): void {
    this.master?.gain.setTargetAtTime(v, this.now, 0.03);
  }

  setEcho(v: number): void {
    this.delayReturn?.gain.setTargetAtTime(v * 0.8, this.now, 0.05);
  }

  setSpace(v: number): void {
    this.space = v;
    this.applySpace();
  }

  /** Live modulation on top of the Space knob (−1…1), from the chord hand's roll. */
  setSpaceMod(v: number): void {
    this.spaceMod = v;
    this.applySpace();
  }

  private applySpace(): void {
    const v = Math.min(1, Math.max(0, this.space + this.spaceMod * 0.6));
    this.reverbReturn?.gain.setTargetAtTime(v * 1.15, this.now, 0.08);
  }

  setDrumLevel(v: number): void {
    this.drumBus?.gain.setTargetAtTime(v, this.now, 0.03);
  }

  setTempo(bpm: number): void {
    // Dotted-eighth echo locks to the grid.
    this.delay?.delayTime.setTargetAtTime(Math.min(1.4, (60 / bpm) * 0.75), this.now, 0.05);
  }

  /** 0…1 — the lead hand's height. Opens the tone and brings in vibrato. */
  setExpression(v: number): void {
    this.expression = v;
    if (!this.ctx) return;
    this.leadTone.frequency.setTargetAtTime(650 * Math.pow(2, v * 4.5), this.now, 0.04);
    const vib = Math.max(0, (v - 0.55) / 0.45);
    this.vibGain.gain.setTargetAtTime(vib * this.leadPatch.vibrato, this.now, 0.08);
  }

  /** 0…1 — the chord hand's height sweeps the pad filter. */
  setPadOpen(v: number): void {
    if (!this.ctx) return;
    this.padFilter.frequency.setTargetAtTime(260 * Math.pow(2, v * 5.2), this.now, 0.06);
  }

  // ------------------------------------------------------------------ lead

  private makeVoice(midi: number, t: number, vel: number, dur: number | null): Voice {
    const ctx = this.ctx!;
    const p = this.leadPatch;
    const f = midiToFreq(midi);
    const vca = ctx.createGain();
    const vcf = ctx.createBiquadFilter();
    vcf.type = "lowpass";
    vcf.Q.value = p.filter.q;
    vcf.frequency.setValueAtTime(Math.min(18000, p.filter.base + p.filter.env), t);
    vcf.frequency.setTargetAtTime(p.filter.base, t, p.filter.decay / 3);
    vcf.connect(vca).connect(this.leadBus);

    const oscs: OscillatorNode[] = [];
    for (const layer of p.layers) {
      const o = ctx.createOscillator();
      o.type = layer.type;
      o.frequency.setValueAtTime(f, t);
      o.detune.value = layer.detune;
      this.vibGain.connect(o.detune);
      const g = ctx.createGain();
      g.gain.value = layer.gain;
      o.connect(g).connect(vcf);
      o.start(t);
      oscs.push(o);
    }
    if (p.fm) {
      const m = ctx.createOscillator();
      m.frequency.setValueAtTime(f * p.fm.ratio, t);
      const mg = ctx.createGain();
      mg.gain.setValueAtTime(p.fm.index * f, t);
      mg.gain.setTargetAtTime(p.fm.index * f * 0.12, t, p.fm.decay / 3);
      m.connect(mg).connect(oscs[0]!.frequency);
      m.start(t);
      oscs.push(m);
    }

    const peak = p.level * vel;
    vca.gain.setValueAtTime(0, t);
    vca.gain.linearRampToValueAtTime(peak, t + p.attack);
    vca.gain.setTargetAtTime(peak * p.sustain, t + p.attack, p.decay / 3);

    const voice: Voice = { oscs, vca, midi, release: p.release };
    if (dur !== null) this.releaseVoice(voice, Math.max(t + dur, t + p.attack + 0.004), false);
    return voice;
  }

  private releaseVoice(v: Voice, t: number, live: boolean): void {
    if (live) hold(v.vca.gain, t);
    v.vca.gain.setTargetAtTime(0, t, v.release / 3.5);
    const end = t + v.release * 1.6 + 0.08;
    for (const o of v.oscs) o.stop(end);
    v.oscs[0]!.onended = () => v.vca.disconnect();
  }

  /** Start (or, with `glide`, bend) the live voice owned by `key`. */
  leadOn(key: string, midi: number, opts: { glide?: boolean; vel?: number } = {}): void {
    if (!this.ctx) return;
    const t = this.now;
    const cur = this.live.get(key);
    if (cur && opts.glide) {
      const f = midiToFreq(midi);
      const n = this.leadPatch.fm ? cur.oscs.length - 1 : cur.oscs.length;
      for (let i = 0; i < n; i++) cur.oscs[i]!.frequency.setTargetAtTime(f, t, 0.03);
      cur.midi = midi;
      return;
    }
    if (cur) this.releaseVoice(cur, t, true);
    this.live.set(key, this.makeVoice(midi, t, opts.vel ?? 0.9, null));
  }

  leadOff(key: string): void {
    const cur = this.live.get(key);
    if (!cur || !this.ctx) return;
    this.live.delete(key);
    this.releaseVoice(cur, this.now, true);
  }

  /** A fully scheduled lead note (looper, autoplay). */
  leadNote(midi: number, t: number, dur: number, vel = 0.8): void {
    if (!this.ctx) return;
    this.makeVoice(midi, Math.max(t, this.now), vel, dur);
  }

  // ------------------------------------------------------------------- pad

  /** Crossfade the pad to `notes` at time `t` (null = silence). */
  setChord(notes: number[] | null, t?: number): void {
    if (!this.ctx) return;
    const key = notes ? `${this.padPatch.id}:${notes.join(",")}` : "";
    if (key === this.padKey) return;
    this.padKey = key;
    const at = Math.max(t ?? 0, this.now);

    for (const v of this.pad) {
      hold(v.vca.gain, at);
      v.vca.gain.setTargetAtTime(0, at, v.release / 3.5);
      const end = at + v.release * 1.6 + 0.1;
      for (const o of v.oscs) o.stop(end);
      v.oscs[0]!.onended = () => v.vca.disconnect();
    }
    this.pad = [];
    if (!notes) return;

    const p = this.padPatch;
    const ctx = this.ctx;
    notes.forEach((midi, i) => {
      const vca = ctx.createGain();
      vca.gain.setValueAtTime(0, at);
      // The bass note of the voicing sits a little forward.
      vca.gain.linearRampToValueAtTime(p.level * (i === 0 ? 1.15 : 0.9), at + p.attack);
      vca.connect(this.padBus);
      const oscs = p.layers.map((layer) => {
        const o = ctx.createOscillator();
        o.type = layer.type;
        o.frequency.value = midiToFreq(midi);
        o.detune.value = layer.detune;
        const g = ctx.createGain();
        g.gain.value = layer.gain;
        o.connect(g).connect(vca);
        o.start(at);
        return o;
      });
      this.pad.push({ oscs, vca, release: p.release });
    });
  }

  /** A short plucked key for the arpeggiator. */
  keyNote(midi: number, t: number, dur: number, vel = 0.8): void {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const f = midiToFreq(midi);
    const o = ctx.createOscillator();
    o.type = "triangle";
    o.frequency.value = f;
    const o2 = ctx.createOscillator();
    o2.type = "sawtooth";
    o2.frequency.value = f;
    o2.detune.value = 6;
    const g2 = ctx.createGain();
    g2.gain.value = 0.35;
    const lp = ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.setValueAtTime(5200, t);
    lp.frequency.setTargetAtTime(700, t, 0.07);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vel, t + 0.004);
    g.gain.setTargetAtTime(0, t + 0.01, Math.max(0.05, dur) / 2.2);
    o.connect(lp);
    o2.connect(g2).connect(lp);
    lp.connect(g).connect(this.keysBus);
    o.start(t);
    o2.start(t);
    const end = t + dur * 2.5 + 0.3;
    o.stop(end);
    o2.stop(end);
    o.onended = () => g.disconnect();
  }

  bass(midi: number, t: number, dur: number, vel = 0.9): void {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const f = midiToFreq(midi);
    const o = ctx.createOscillator();
    o.type = "sawtooth";
    o.frequency.value = f;
    const sub = ctx.createOscillator();
    sub.type = "sine";
    sub.frequency.value = f;
    const lp = ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.Q.value = 3;
    lp.frequency.setValueAtTime(1100, t);
    lp.frequency.setTargetAtTime(260, t, 0.06);
    const og = ctx.createGain();
    og.gain.value = 0.45;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vel, t + 0.006);
    g.gain.setTargetAtTime(0, t + Math.max(0.03, dur * 0.85), 0.03);
    o.connect(og).connect(lp);
    sub.connect(lp);
    lp.connect(g).connect(this.bassBus);
    o.start(t);
    sub.start(t);
    const end = t + dur + 0.25;
    o.stop(end);
    sub.stop(end);
    o.onended = () => g.disconnect();
  }

  // ----------------------------------------------------------------- drums

  private noiseSrc(t: number, dur: number): AudioBufferSourceNode {
    const src = this.ctx!.createBufferSource();
    src.buffer = this.noise;
    src.start(t, Math.random() * 1.2, dur + 0.05);
    return src;
  }

  drum(voice: DrumVoice, t: number, vel = 1): void {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const out = this.drumBus;
    const env = (peak: number, decay: number, attack = 0.001): GainNode => {
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(peak * vel, t + attack);
      g.gain.setTargetAtTime(0, t + attack, decay / 3);
      g.connect(out);
      return g;
    };
    switch (voice) {
      case "kick": {
        const o = ctx.createOscillator();
        o.frequency.setValueAtTime(155, t);
        o.frequency.exponentialRampToValueAtTime(46, t + 0.11);
        o.connect(env(1.15, 0.32));
        o.start(t);
        o.stop(t + 0.6);
        const click = this.noiseSrc(t, 0.02);
        const hp = ctx.createBiquadFilter();
        hp.type = "highpass";
        hp.frequency.value = 1800;
        click.connect(hp).connect(env(0.22, 0.012));
        // Pump the pad out of the kick's way.
        this.padDuck.gain.setTargetAtTime(0.5, t, 0.004);
        this.padDuck.gain.setTargetAtTime(1, t + 0.07, 0.1);
        break;
      }
      case "snare": {
        const n = this.noiseSrc(t, 0.3);
        const bp = ctx.createBiquadFilter();
        bp.type = "bandpass";
        bp.frequency.value = 2100;
        bp.Q.value = 0.7;
        n.connect(bp).connect(env(0.62, 0.17));
        const o = ctx.createOscillator();
        o.type = "triangle";
        o.frequency.setValueAtTime(240, t);
        o.frequency.exponentialRampToValueAtTime(170, t + 0.08);
        o.connect(env(0.4, 0.09));
        o.start(t);
        o.stop(t + 0.3);
        break;
      }
      case "hat":
      case "open": {
        const open = voice === "open";
        const n = this.noiseSrc(t, open ? 0.5 : 0.1);
        const hp = ctx.createBiquadFilter();
        hp.type = "highpass";
        hp.frequency.value = 7600;
        n.connect(hp).connect(env(open ? 0.24 : 0.2, open ? 0.3 : 0.04));
        break;
      }
      case "clap": {
        for (let i = 0; i < 3; i++) {
          const n = this.noiseSrc(t + i * 0.011, 0.25);
          const bp = ctx.createBiquadFilter();
          bp.type = "bandpass";
          bp.frequency.value = 1300;
          bp.Q.value = 1.1;
          const g = ctx.createGain();
          const s = t + i * 0.011;
          g.gain.setValueAtTime(0, s);
          g.gain.linearRampToValueAtTime(0.5 * vel, s + 0.001);
          g.gain.setTargetAtTime(0, s + 0.001, i === 2 ? 0.06 : 0.006);
          n.connect(bp).connect(g).connect(out);
        }
        break;
      }
      case "perc": {
        const o = ctx.createOscillator();
        o.type = "triangle";
        o.frequency.setValueAtTime(880, t);
        o.frequency.exponentialRampToValueAtTime(620, t + 0.03);
        o.connect(env(0.4, 0.05));
        o.start(t);
        o.stop(t + 0.2);
        break;
      }
    }
  }

  // --------------------------------------------------------------- metering

  /** RMS of the master bus, roughly 0…1. */
  level(): number {
    if (!this.analyser) return 0;
    this.analyser.getFloatTimeDomainData(this.wave);
    let s = 0;
    for (let i = 0; i < this.wave.length; i += 4) s += this.wave[i]! * this.wave[i]!;
    return Math.min(1, Math.sqrt(s / (this.wave.length / 4)) * 2.6);
  }

  waveform(): Float32Array {
    return this.wave;
  }

  // -------------------------------------------------------------- recording

  get recording(): boolean {
    return this.recorder?.state === "recording";
  }

  startRecording(): boolean {
    if (!this.ctx || typeof MediaRecorder === "undefined") return false;
    if (!this.recDest) {
      this.recDest = this.ctx.createMediaStreamDestination();
      this.master.connect(this.recDest);
    }
    try {
      this.recorder = new MediaRecorder(this.recDest.stream);
    } catch {
      return false;
    }
    this.recorder.start();
    return true;
  }

  stopRecording(): Promise<Blob | null> {
    const rec = this.recorder;
    if (!rec || rec.state !== "recording") return Promise.resolve(null);
    return new Promise((resolve) => {
      const chunks: Blob[] = [];
      rec.ondataavailable = (e) => chunks.push(e.data);
      rec.onstop = () => resolve(new Blob(chunks, { type: rec.mimeType || "audio/webm" }));
      rec.stop();
    });
  }

  panic(): void {
    for (const key of Array.from(this.live.keys())) this.leadOff(key);
    this.setChord(null);
  }
}
