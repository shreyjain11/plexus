import { DRUM_VOICES, Engine, LEAD_PATCHES, PAD_PATCHES, type DrumVoice } from "../audio/engine";
import { Looper, type LoopState } from "../audio/looper";
import { GROOVES, STEPS, cloneGrid, type Grid } from "../audio/patterns";
import { Transport } from "../audio/transport";
import { deadzone, type Pt } from "../gesture/hands";
import { HandTracker, type CameraStatus, type TrackedHand } from "../gesture/tracker";
import {
  PROGRESSIONS,
  applyPreset,
  buildLadder,
  harmonyAbove,
  mod12,
  transposeChords,
  voiceChord,
  type Chord,
  type ScaleId,
  type SnapMode,
} from "../music/theory";
import { MidiOut } from "./midi";
import { createStore } from "./store";

// ------------------------------------------------------------------ state

export interface Settings {
  keyRoot: number;
  scale: ScaleId;
  chords: Chord[];
  presetId: string | null;
  snap: SnapMode;
  octave: number;
  leadPatch: string;
  padPatch: string;
  grooveId: string;
  grid: Grid;
  bass: (number | null)[];
  bassOn: boolean;
  bpm: number;
  swing: number;
  volume: number;
  echo: number;
  space: number;
  drums: number;
  autoChords: boolean;
  arp: boolean;
  quantize: boolean;
  swapHands: boolean;
  shade: number;
}

const DEFAULT_PRESET = PROGRESSIONS[0]!;
const DEFAULT_GROOVE = GROOVES[0]!;

export function defaultSettings(): Settings {
  return {
    keyRoot: 9,
    scale: DEFAULT_PRESET.scale,
    chords: applyPreset(DEFAULT_PRESET, 9),
    presetId: DEFAULT_PRESET.id,
    snap: "scale",
    octave: 0,
    leadPatch: "glass",
    padPatch: "warm",
    grooveId: DEFAULT_GROOVE.id,
    grid: cloneGrid(DEFAULT_GROOVE.grid),
    bass: [...DEFAULT_GROOVE.bass],
    bassOn: true,
    bpm: DEFAULT_GROOVE.bpm,
    swing: DEFAULT_GROOVE.swing,
    volume: 0.85,
    echo: 0.35,
    space: 0.35,
    drums: 0.8,
    autoChords: false,
    arp: false,
    quantize: true,
    swapHands: false,
    shade: 0.55,
  };
}

const STORAGE_KEY = "plexus.instrument.v1";

function sanitize(raw: unknown): Settings {
  const d = defaultSettings();
  if (!raw || typeof raw !== "object") return d;
  const merged = { ...d, ...(raw as Partial<Settings>) };
  // Anything structurally off falls back to the default rather than crashing the audio thread.
  if (!Array.isArray(merged.chords) || merged.chords.length !== 4) merged.chords = d.chords;
  if (!merged.grid || DRUM_VOICES.some((v) => merged.grid[v]?.length !== STEPS)) merged.grid = d.grid;
  if (!Array.isArray(merged.bass) || merged.bass.length !== STEPS) merged.bass = d.bass;
  merged.bpm = Math.min(180, Math.max(60, Number(merged.bpm) || d.bpm));
  merged.keyRoot = mod12(Number(merged.keyRoot) || 0);
  return merged;
}

export function encodeShare(s: Settings): string {
  const json = JSON.stringify(s);
  return btoa(unescape(encodeURIComponent(json))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function decodeShare(code: string): Settings | null {
  try {
    const b64 = code.replace(/-/g, "+").replace(/_/g, "/");
    return sanitize(JSON.parse(decodeURIComponent(escape(atob(b64)))));
  } catch {
    return null;
  }
}

function loadSettings(): Settings {
  if (typeof window === "undefined") return defaultSettings();
  const m = /[#&]s=([\w-]+)/.exec(window.location.hash);
  if (m) {
    const shared = decodeShare(m[1]!);
    if (shared) {
      history.replaceState(null, "", window.location.pathname + window.location.search);
      return shared;
    }
  }
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? sanitize(JSON.parse(raw)) : defaultSettings();
  } catch {
    return defaultSettings();
  }
}

export interface Live {
  started: boolean;
  camera: CameraStatus;
  cameraMsg: string;
  hands: number;
  playing: boolean;
  loop: LoopState;
  layers: number;
  taking: boolean;
  takeUrl: string | null;
  chordSlot: number;
  autoplay: boolean;
  midi: boolean;
  midiName: string;
  toast: string;
}

export const settings = createStore<Settings>(loadSettings());

export const live = createStore<Live>({
  started: false,
  camera: "off",
  cameraMsg: "",
  hands: 0,
  playing: false,
  loop: "idle",
  layers: 0,
  taking: false,
  takeUrl: null,
  chordSlot: -1,
  autoplay: false,
  midi: false,
  midiName: "",
  toast: "",
});

// ------------------------------------------------------------- controller

export type LeadMode = "note" | "harmony" | "glide" | "high";
/** Thumb → index / middle / ring / pinky on the melody hand. */
export const FINGER_MODES: LeadMode[] = ["note", "harmony", "glide", "high"];

interface LeadSource {
  lane: number;
  midi: number;
  mode: LeadMode;
  /** Position inside the lane strip, 0…1. */
  x: number;
  /** Expression, 0…1. */
  y: number;
}

export interface Layout {
  lanes: [number, number];
  chords: [number, number];
  /** Vertical extent of the four chord cells. */
  chordY: [number, number];
}

/** A demo tune, stored the way the looper stores a take so you can play over it. */
export interface Song {
  id: string;
  name: string;
  blurb: string;
  keyRoot: number;
  presetId: string;
  grooveId: string;
  bpm: number;
  bars: number;
  /** [step, length in steps, string index] */
  notes: [number, number, number][];
}

export const SONGS: Song[] = [
  {
    id: "first-light",
    name: "First Light",
    blurb: "An original four-bar tune in A minor. It loads as a loop — play over it.",
    keyRoot: 9,
    presetId: "dusk",
    grooveId: "drift",
    bpm: 96,
    bars: 4,
    notes: [
      [0, 3, 11], [4, 2, 9], [6, 2, 8], [8, 4, 7], [14, 2, 6],
      [16, 3, 7], [20, 2, 9], [22, 2, 11], [24, 4, 10], [30, 2, 9],
      [32, 3, 11], [36, 2, 13], [38, 2, 11], [40, 2, 10], [42, 4, 9],
      [48, 3, 8], [52, 2, 10], [54, 2, 8], [56, 6, 7],
    ],
  },
];

export type AppEvent =
  | { type: "note"; src: string; midi: number }
  | { type: "chord"; src: string; slot: number };

const KEY_LANES = "asdfghjkl;'";
const DRUM_MIDI: Record<DrumVoice, number> = { kick: 36, snare: 38, hat: 42, open: 46, clap: 39, perc: 76 };

const clamp01 = (v: number): number => Math.min(1, Math.max(0, v));

class Plexus {
  readonly engine = new Engine();
  readonly looper = new Looper(4, STEPS);
  readonly tracker = new HandTracker();
  readonly midi = new MidiOut();
  readonly transport = new Transport(
    () => this.engine.now,
    (step, time, dur) => this.onStep(step, time, dur),
  );

  // ---- read by the canvas every frame (never triggers React) ----
  ladder: number[] = [];
  leads = new Map<string, LeadSource>();
  hands: TrackedHand[] = [];
  /** Scheduled notes (looper, autoplay) so the stage can light them on time. */
  ghosts: { midi: number; t0: number; t1: number; fired: boolean }[] = [];
  /** Notes that just began, for particle bursts. */
  bursts: { midi: number; lane: number; y: number }[] = [];
  slot = -1;
  /** Where the melody hand / mouse is hovering: x across the strings, y = expression. */
  cursor: { x: number; y: number } | null = null;
  /** The chord hand's filter position 0…1, or null when no chord hand is up. */
  padOpen: number | null = null;
  /** Which part of the stage the tutorial is pointing at. */
  coach: "lanes" | "chords" | null = null;
  private listeners = new Set<(e: AppEvent) => void>();
  /** Maps a mirrored, video-normalized point to stage-normalized space. */
  mapVideo: (p: Pt) => Pt = (p) => p;

  private manual: { src: string; slot: number }[] = [];
  private loopChord: { slot: number; end: number } | null = null;
  private chordNotes: number[] = [];
  private arpCount = 0;
  /** The step most recently handed to the scheduler. */
  private curStep = 0;
  private handLead = false;
  private handCursor = false;
  private handTouch = -1;
  private handChord = -1;
  private keysDown = new Set<string>();
  private taps: number[] = [];
  private auto = { lane: 4, rest: 0 };
  private toastTimer: number | null = null;

  constructor() {
    this.rebuildLadder();
    settings.subscribe(() => this.sync());
    this.tracker.onStatus = (camera, cameraMsg) => live.set({ camera, cameraMsg });
    this.tracker.onHands = (hands) => this.onHands(hands);
    if (typeof document !== "undefined") {
      document.addEventListener("visibilitychange", () => {
        if (document.hidden) this.releaseAll();
      });
    }
  }

  on(fn: (e: AppEvent) => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private emit(e: AppEvent): void {
    this.listeners.forEach((fn) => fn(e));
  }

  // ------------------------------------------------------------ lifecycle

  /** Unlock audio. Safe to call on every gesture. */
  async start(): Promise<void> {
    const first = !this.engine.ctx;
    const ready = this.engine.start();
    if (first) this.sync();
    live.set({ started: true });
    await ready;
  }

  private lastPersist = "";

  private sync(): void {
    const s = settings.get();
    const e = this.engine;
    const lead = LEAD_PATCHES.find((p) => p.id === s.leadPatch) ?? LEAD_PATCHES[0]!;
    const pad = PAD_PATCHES.find((p) => p.id === s.padPatch) ?? PAD_PATCHES[0]!;
    e.leadPatch = lead;
    e.padPatch = pad;
    e.setVolume(s.volume);
    e.setEcho(s.echo);
    e.setSpace(s.space);
    e.setDrumLevel(s.drums);
    e.setTempo(s.bpm);
    this.transport.bpm = s.bpm;
    this.transport.swing = s.swing;
    this.looper.quantize = s.quantize;
    this.rebuildLadder();
    this.applyChord(undefined, true);
    try {
      const json = JSON.stringify(s);
      if (json !== this.lastPersist) {
        this.lastPersist = json;
        localStorage.setItem(STORAGE_KEY, json);
      }
    } catch {
      /* storage unavailable — the session still works */
    }
  }

  layout(): Layout {
    const swap = settings.get().swapHands;
    return swap
      ? { lanes: [0.03, 0.7], chords: [0.75, 0.98], chordY: [0.12, 0.88] }
      : { lanes: [0.3, 0.97], chords: [0.02, 0.25], chordY: [0.12, 0.88] };
  }

  toast(msg: string): void {
    live.set({ toast: msg });
    if (this.toastTimer !== null) clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => live.set({ toast: "" }), 2600);
  }

  // ---------------------------------------------------------------- chords

  private currentChord(): Chord | null {
    return this.slot >= 0 ? (settings.get().chords[this.slot] ?? null) : null;
  }

  private rebuildLadder(): void {
    const s = settings.get();
    this.ladder = buildLadder(s.keyRoot, s.scale, s.snap, this.currentChord(), s.octave);
  }

  private resolveSlot(): number {
    const top = this.manual[this.manual.length - 1];
    if (top) return top.slot;
    if (this.loopChord) return this.loopChord.slot;
    if ((settings.get().autoChords || live.get().autoplay) && this.transport.playing) {
      return Math.floor(this.curStep / STEPS) % 4;
    }
    return -1;
  }

  private applyChord(time?: number, force = false, slotOverride?: number): void {
    const slot = slotOverride ?? this.resolveSlot();
    if (slot === this.slot && !force) return;
    const changed = slot !== this.slot;
    this.slot = slot;
    const s = settings.get();
    const chord = this.currentChord();
    const notes = chord ? voiceChord(chord) : [];
    const arp = s.arp && this.transport.playing;
    this.engine.setChord(chord && !arp ? notes : null, time);

    if (this.midi.active && notes.join() !== this.chordNotes.join()) {
      const at = this.midiTime(time);
      for (const n of this.chordNotes) this.midi.off(1, n, at);
      for (const n of notes) this.midi.on(1, n, 84, at);
    }
    this.chordNotes = notes;
    if (changed) {
      this.arpCount = 0;
      live.set({ chordSlot: slot });
      if (s.snap === "chord") this.rebuildLadder();
    }
  }

  chordDown(src: string, slot: number): void {
    void this.start();
    this.manual = this.manual.filter((m) => m.src !== src);
    this.manual.push({ src, slot });
    this.applyChord();
    this.emit({ type: "chord", src, slot });
    if (this.transport.playing) {
      this.looper.noteEnd(`c:${src}`, this.pos());
      this.looper.noteStart(`c:${src}`, "chord", slot, this.pos());
    }
  }

  chordUp(src: string): void {
    if (!this.manual.some((m) => m.src === src)) return;
    this.manual = this.manual.filter((m) => m.src !== src);
    this.looper.noteEnd(`c:${src}`, this.pos());
    this.applyChord();
  }

  // ------------------------------------------------------------------ lead

  private pos(): number {
    return this.transport.positionAt(this.engine.now);
  }

  private midiTime(time?: number): number | undefined {
    if (time === undefined) return undefined;
    return performance.now() + Math.max(0, time - this.engine.now) * 1000;
  }

  private laneAt(x: number, prev: number): number {
    const n = this.ladder.length;
    const f = clamp01(x) * n;
    // Sticky lanes: a held note only changes once the hand is clearly in the next lane.
    if (prev >= 0 && Math.abs(f - (prev + 0.5)) < 0.68) return Math.min(prev, n - 1);
    return Math.min(n - 1, Math.max(0, Math.floor(f)));
  }

  private pitch(lane: number, mode: LeadMode): number {
    const base = this.ladder[Math.min(lane, this.ladder.length - 1)] ?? 60;
    return mode === "high" ? base + 12 : base;
  }

  private voiceOn(src: string, midi: number, glide: boolean, vel: number): void {
    this.engine.leadOn(src, midi, { glide, vel });
    if (this.transport.playing) {
      this.looper.noteEnd(`l:${src}`, this.pos());
      this.looper.noteStart(`l:${src}`, "lead", midi, this.pos());
    }
  }

  private voiceOff(src: string): void {
    this.engine.leadOff(src);
    this.looper.noteEnd(`l:${src}`, this.pos());
  }

  private sound(src: string, s: LeadSource, prevMidi: number | null): void {
    const { keyRoot, scale } = settings.get();
    const glide = s.mode === "glide" && prevMidi !== null;
    const vel = 0.62 + s.y * 0.38;
    this.voiceOn(src, s.midi, glide, vel);
    if (s.mode === "harmony") this.voiceOn(`${src}~`, harmonyAbove(s.midi, keyRoot, scale), false, vel * 0.7);
    if (this.midi.active) {
      if (prevMidi !== null) this.midi.off(0, prevMidi);
      this.midi.on(0, s.midi, Math.round(vel * 127));
    }
    this.bursts.push({ midi: s.midi, lane: s.lane, y: s.y });
    this.emit({ type: "note", src, midi: s.midi });
  }

  leadDown(src: string, x: number, y: number, mode: LeadMode = "note"): void {
    void this.start();
    if (this.leads.has(src)) this.leadUp(src);
    const lane = this.laneAt(x, -1);
    const s: LeadSource = { lane, midi: this.pitch(lane, mode), mode, x, y: clamp01(y) };
    this.leads.set(src, s);
    this.engine.setExpression(s.y);
    this.sound(src, s, null);
  }

  leadMove(src: string, x: number, y: number): void {
    const s = this.leads.get(src);
    if (!s) return;
    s.x = x;
    s.y = clamp01(y);
    this.engine.setExpression(s.y);
    const lane = this.laneAt(x, s.lane);
    const midi = this.pitch(lane, s.mode);
    if (midi === s.midi) return;
    const prev = s.midi;
    s.lane = lane;
    s.midi = midi;
    this.sound(src, s, prev);
  }

  leadUp(src: string): void {
    const s = this.leads.get(src);
    if (!s) return;
    this.leads.delete(src);
    this.voiceOff(src);
    if (s.mode === "harmony") this.voiceOff(`${src}~`);
    if (this.midi.active) this.midi.off(0, s.midi);
  }

  releaseAll(): void {
    for (const src of Array.from(this.leads.keys())) this.leadUp(src);
    this.manual = [];
    this.handLead = false;
    this.handTouch = -1;
    this.handChord = -1;
    this.keysDown.clear();
    this.applyChord();
  }

  // ----------------------------------------------------------------- hands

  private onHands(hands: TrackedHand[]): void {
    this.hands = hands;
    if (hands.length !== live.get().hands) live.set({ hands: hands.length });
    const leadSide = settings.get().swapHands ? "left" : "right";
    const lead = hands.find((h) => h.side === leadSide);
    const chord = hands.find((h) => h.side !== leadSide);
    const lay = this.layout();

    if (lead) {
      this.handCursor = true;
      const p = this.mapVideo(lead.pinch);
      const x = (p.x - lay.lanes[0]) / (lay.lanes[1] - lay.lanes[0]);
      const y = clamp01(1 - (p.y - 0.12) / 0.76);
      this.cursor = { x, y };
      if (lead.touch !== this.handTouch) {
        if (this.handLead) this.leadUp("hand");
        this.handLead = lead.touch >= 0;
        this.handTouch = lead.touch;
        if (this.handLead) this.leadDown("hand", x, y, FINGER_MODES[lead.touch]);
      } else if (this.handLead) {
        this.leadMove("hand", x, y);
      } else {
        this.engine.setExpression(y);
      }
    } else if (this.handLead || this.handTouch !== -1 || this.handCursor) {
      this.cursor = null;
      this.leadUp("hand");
      this.handLead = false;
      this.handTouch = -1;
      this.handCursor = false;
    }

    if (chord) {
      if (chord.touch !== this.handChord) {
        this.handChord = chord.touch;
        if (chord.touch >= 0) this.chordDown("hand", chord.touch);
        else this.chordUp("hand");
      }
      const c = this.mapVideo(chord.center);
      this.padOpen = clamp01(1 - (c.y - 0.2) / 0.65);
      this.engine.setPadOpen(this.padOpen);
      this.engine.setSpaceMod(deadzone(chord.roll, 0.22, 1.1));
    } else if (this.handChord !== -1 || this.padOpen !== null) {
      this.handChord = -1;
      this.padOpen = null;
      this.chordUp("hand");
      this.engine.setSpaceMod(0);
    }
  }

  async enableCamera(video: HTMLVideoElement): Promise<void> {
    await this.start();
    await this.tracker.enable(video);
  }

  disableCamera(): void {
    this.tracker.disable();
    this.cursor = null;
    this.padOpen = null;
    this.engine.setSpaceMod(0);
    this.engine.setPadOpen(0.55);
  }

  // -------------------------------------------------------------- keyboard

  /** Returns true when the key was consumed. */
  keyDown(key: string, shift: boolean, repeat: boolean): boolean {
    const k = key.toLowerCase();
    const lane = KEY_LANES.indexOf(k);
    if (lane >= 0) {
      if (repeat || this.keysDown.has(k)) return true;
      this.keysDown.add(k);
      const n = this.ladder.length;
      this.leadDown(`key:${k}`, (Math.min(lane, n - 1) + 0.5) / n, 0.62, shift ? "harmony" : "note");
      return true;
    }
    if (k >= "1" && k <= "4") {
      if (!repeat) this.chordDown(`key:${k}`, Number(k) - 1);
      return true;
    }
    if (repeat) return false;
    switch (k) {
      case " ":
        this.togglePlay();
        return true;
      case "r":
        this.toggleLoop();
        return true;
      case "backspace":
        this.undoLoop();
        return true;
      case "z":
        settings.set({ octave: Math.max(-2, settings.get().octave - 1) });
        return true;
      case "x":
        settings.set({ octave: Math.min(2, settings.get().octave + 1) });
        return true;
      case "t":
        this.tapTempo();
        return true;
      default:
        return false;
    }
  }

  keyUp(key: string): void {
    const k = key.toLowerCase();
    if (this.keysDown.delete(k)) this.leadUp(`key:${k}`);
    if (k >= "1" && k <= "4") this.chordUp(`key:${k}`);
  }

  // ------------------------------------------------------------- transport

  togglePlay(force?: boolean): void {
    void this.start().then(() => {
      const want = force ?? !this.transport.playing;
      if (want === this.transport.playing) return;
      if (want) {
        this.curStep = 0;
        this.transport.start();
      } else {
        this.transport.stop();
        this.loopChord = null;
        if (this.looper.state === "armed" || this.looper.state === "recording") this.looper.arm();
        if (live.get().autoplay) live.set({ autoplay: false });
      }
      live.set({ playing: want, loop: this.looper.state, layers: this.looper.layers.length });
      this.applyChord(undefined, true);
    });
  }

  toggleLoop(): void {
    void this.start().then(() => {
      if (!this.transport.playing) {
        this.transport.start();
        live.set({ playing: true });
      }
      this.looper.arm();
      live.set({ loop: this.looper.state, layers: this.looper.layers.length });
      if (this.looper.state === "armed") this.toast("Loop armed — recording starts on the next 4-bar line");
    });
  }

  undoLoop(): void {
    this.looper.undo();
    live.set({ loop: this.looper.state, layers: this.looper.layers.length });
  }

  clearLoop(): void {
    this.looper.clear();
    this.looper.length = 4 * STEPS;
    this.loopChord = null;
    live.set({ loop: "idle", layers: 0 });
    this.applyChord();
  }

  toggleAutoplay(): void {
    void this.start().then(() => {
      const on = !live.get().autoplay;
      live.set({ autoplay: on });
      this.auto = { lane: Math.floor(this.ladder.length / 2), rest: 0 };
      if (on && !this.transport.playing) {
        this.transport.start();
        live.set({ playing: true });
      }
      this.applyChord(undefined, true);
    });
  }

  tapTempo(): void {
    const now = performance.now();
    this.taps = this.taps.filter((t) => now - t < 2400);
    this.taps.push(now);
    if (this.taps.length < 3) return;
    const gaps = this.taps.slice(1).map((t, i) => t - this.taps[i]!);
    const avg = gaps.reduce((a, b) => a + b, 0) / gaps.length;
    settings.set({ bpm: Math.round(Math.min(180, Math.max(60, 60000 / avg))) });
  }

  private onStep(step: number, time: number, dur: number): void {
    const s = settings.get();
    const e = this.engine;
    const i = step % STEPS;
    this.curStep = step;

    const before = this.looper.state;
    this.looper.onStep(step);
    if (this.looper.state !== before) {
      live.set({ loop: this.looper.state, layers: this.looper.layers.length });
    }

    // Loop events first, so a recorded chord change lands before bass + arp read it.
    for (const ev of this.looper.eventsAt(step)) {
      const t = time + (ev.start - Math.floor(ev.start)) * dur;
      if (ev.kind === "lead") {
        e.leadNote(ev.midi, t, ev.dur * dur, 0.78);
        this.ghosts.push({ midi: ev.midi, t0: t, t1: t + ev.dur * dur, fired: false });
        if (this.midi.active) {
          this.midi.on(0, ev.midi, 96, this.midiTime(t));
          this.midi.off(0, ev.midi, this.midiTime(t + ev.dur * dur));
        }
      } else {
        this.loopChord = { slot: ev.slot, end: step + ev.dur };
      }
    }
    if (this.loopChord && step >= this.loopChord.end) this.loopChord = null;
    this.applyChord(time);

    for (const v of DRUM_VOICES) {
      if (!s.grid[v][i]) continue;
      const vel = v === "hat" ? (i % 4 === 0 ? 0.95 : i % 2 === 0 ? 0.75 : 0.5) : i % 4 === 0 ? 1 : 0.82;
      e.drum(v, time, vel);
      if (this.midi.active) this.midi.on(9, DRUM_MIDI[v], Math.round(vel * 110), this.midiTime(time));
    }

    const chord = this.currentChord();
    if (chord) {
      const off = s.bass[i];
      if (s.bassOn && off !== null && off !== undefined) {
        let n = 24 + mod12(chord.root);
        if (n < 28) n += 12;
        e.bass(n + off, time, dur * 1.7);
      }
      if (s.arp) {
        const tones = voiceChord(chord).slice(1);
        const seq = [...tones, tones[0]! + 12, ...tones.slice(1).reverse()];
        e.keyNote(seq[this.arpCount % seq.length]! + 12, time, dur * 1.6, i % 4 === 0 ? 0.85 : 0.6);
        this.arpCount++;
      }
    }

    if (live.get().autoplay) this.autoMelody(step, time, dur);
  }

  /** A small generative soloist: a chord-aware random walk along the ladder. */
  private autoMelody(step: number, time: number, dur: number): void {
    const i = step % STEPS;
    if (step < this.auto.rest || i % 2 === 1) return;
    const strong = i % 4 === 0;
    if (Math.random() > (strong ? 0.9 : 0.5)) return;
    const n = this.ladder.length;
    const chord = this.currentChord();
    const tones = chord ? voiceChord(chord).map(mod12) : [];
    let lane = this.auto.lane + Math.round((Math.random() - 0.5) * 5);
    lane = Math.min(n - 2, Math.max(2, lane));
    if (strong) {
      // Land strong beats on a chord tone when one is a step away.
      for (const d of [0, 1, -1, 2, -2]) {
        const cand = lane + d;
        if (cand >= 0 && cand < n && tones.includes(mod12(this.ladder[cand]!))) {
          lane = cand;
          break;
        }
      }
    }
    this.auto.lane = lane;
    const len = strong && Math.random() < 0.4 ? 4 : Math.random() < 0.5 ? 2 : 1.5;
    this.auto.rest = step + (len >= 4 ? 4 : 2);
    const midi = this.ladder[lane]!;
    this.engine.leadNote(midi, time, len * dur * 0.9, 0.7);
    this.ghosts.push({ midi, t0: time, t1: time + len * dur * 0.9, fired: false });
  }

  /** 0…1 through the loop, for the dock's progress ring. */
  loopPhase(): number {
    if (!this.transport.playing) return 0;
    const a = this.transport.audibleStep();
    return a < 0 ? 0 : (a % this.looper.length) / this.looper.length;
  }

  // ---------------------------------------------------------------- extras

  async toggleTake(): Promise<void> {
    await this.start();
    if (this.engine.recording) {
      const blob = await this.engine.stopRecording();
      const old = live.get().takeUrl;
      if (old) URL.revokeObjectURL(old);
      live.set({ taking: false, takeUrl: blob ? URL.createObjectURL(blob) : null });
      if (blob) this.toast("Take saved — download it from the top bar");
    } else if (this.engine.startRecording()) {
      live.set({ taking: true });
    } else {
      this.toast("This browser can't record audio");
    }
  }

  async toggleMidi(): Promise<void> {
    if (this.midi.active) {
      this.midi.disable();
      live.set({ midi: false, midiName: "" });
      return;
    }
    const ok = await this.midi.enable();
    live.set({ midi: ok, midiName: this.midi.name });
    this.toast(ok ? `MIDI out → ${this.midi.name}` : "No MIDI output found (Chrome or Edge, with a device or virtual port)");
  }

  async share(): Promise<void> {
    const url = `${location.origin}${location.pathname}#s=${encodeShare(settings.get())}`;
    try {
      await navigator.clipboard.writeText(url);
      this.toast("Link copied — it opens this exact setup");
    } catch {
      history.replaceState(null, "", url);
      this.toast("Link is in the address bar");
    }
  }

  // ------------------------------------------------------- setting helpers

  setKey(keyRoot: number): void {
    const s = settings.get();
    settings.set({ keyRoot, chords: transposeChords(s.chords, keyRoot - s.keyRoot) });
  }

  setPreset(id: string): void {
    const p = PROGRESSIONS.find((x) => x.id === id);
    if (!p) return;
    settings.set({ presetId: id, scale: p.scale, chords: applyPreset(p, settings.get().keyRoot) });
  }

  setChordAt(slot: number, chord: Chord): void {
    const chords = settings.get().chords.map((c, i) => (i === slot ? chord : c));
    settings.set({ chords, presetId: null });
  }

  /** Load a demo song into the looper and start the band. */
  playSong(id: string): void {
    const song = SONGS.find((x) => x.id === id);
    const preset = PROGRESSIONS.find((p) => p.id === song?.presetId);
    const groove = GROOVES.find((g) => g.id === song?.grooveId);
    if (!song || !preset || !groove) return;
    void this.start().then(() => {
      settings.set({
        keyRoot: song.keyRoot,
        scale: preset.scale,
        chords: applyPreset(preset, song.keyRoot),
        presetId: preset.id,
        snap: "scale",
        octave: 0,
        grooveId: groove.id,
        grid: cloneGrid(groove.grid),
        bass: [...groove.bass],
        swing: groove.swing,
        bpm: song.bpm,
        autoChords: true,
      });
      this.looper.clear();
      this.loopChord = null;
      this.looper.length = song.bars * STEPS;
      this.looper.layers = [
        song.notes.map(([start, dur, lane]) => ({
          kind: "lead" as const,
          start,
          dur,
          midi: this.ladder[Math.min(lane, this.ladder.length - 1)]!,
        })),
      ];
      this.looper.state = "playing";
      if (this.transport.playing) this.transport.stop();
      this.curStep = 0;
      this.transport.start();
      live.set({ playing: true, loop: "playing", layers: 1, autoplay: false });
      this.applyChord(undefined, true);
      this.toast(`${song.name} is looping — play over it`);
    });
  }

  setGroove(id: string): void {
    const g = GROOVES.find((x) => x.id === id);
    if (!g) return;
    settings.set({ grooveId: id, grid: cloneGrid(g.grid), bass: [...g.bass], bpm: g.bpm, swing: g.swing });
  }

  toggleStep(voice: DrumVoice, i: number): void {
    const grid = cloneGrid(settings.get().grid);
    grid[voice][i] = !grid[voice][i];
    settings.set({ grid });
    if (grid[voice][i] && !this.transport.playing) this.engine.drum(voice, this.engine.now + 0.01);
  }

  reset(): void {
    this.clearLoop();
    settings.set(defaultSettings());
  }
}

export const app = new Plexus();

if (typeof window !== "undefined") {
  (window as unknown as { __plexus: Plexus }).__plexus = app;
}
