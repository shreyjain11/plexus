import { useEffect, useState } from "react";
import { DRUM_VOICES, LEAD_PATCHES, PAD_PATCHES } from "../audio/engine";
import { GROOVES, STEPS } from "../audio/patterns";
import { app, live, settings, type Settings } from "../core/app";
import { SONGS } from "../music/songs";
import { useStore } from "../core/store";
import {
  NOTE_NAMES,
  PROGRESSIONS,
  QUALITIES,
  SCALES,
  chordName,
  type Quality,
  type ScaleId,
  type SnapMode,
} from "../music/theory";

export type Tab = "songs" | "beat" | "sound" | "chords" | "setup";
export const TABS: { id: Tab; label: string }[] = [
  { id: "songs", label: "Songs" },
  { id: "beat", label: "Beat" },
  { id: "sound", label: "Sound" },
  { id: "chords", label: "Chords" },
  { id: "setup", label: "Setup" },
];

function Slider(props: {
  label: string;
  value: number;
  min?: number;
  max?: number;
  step?: number;
  display?: string;
  onChange: (v: number) => void;
}) {
  const { label, value, min = 0, max = 1, step = 0.01, display, onChange } = props;
  return (
    <label className="slider">
      <span className="slider-label">{label}</span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
      />
      <span className="slider-value">{display ?? Math.round(((value - min) / (max - min)) * 100)}</span>
    </label>
  );
}

function Chips<T extends string>(props: {
  label: string;
  options: { id: T; name: string }[];
  value: T | null;
  onPick: (id: T) => void;
}) {
  return (
    <div className="chips" role="group" aria-label={props.label}>
      {props.options.map((o) => (
        <button key={o.id} type="button" className="chip" aria-pressed={props.value === o.id} onClick={() => props.onPick(o.id)}>
          {o.name}
        </button>
      ))}
    </div>
  );
}

function Toggle(props: { label: string; hint?: string; on: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="toggle">
      <input type="checkbox" checked={props.on} onChange={(e) => props.onChange(e.target.checked)} />
      <span className="toggle-track" aria-hidden />
      <span className="toggle-text">
        {props.label}
        {props.hint && <small>{props.hint}</small>}
      </span>
    </label>
  );
}

function StepGrid({ s }: { s: Settings }) {
  const [head, setHead] = useState(-1);
  useEffect(() => {
    let raf = 0;
    const loop = () => {
      const a = app.transport.audibleStep();
      setHead(a < 0 ? -1 : a % STEPS);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);
  return (
    <div className="grid" role="group" aria-label="Drum steps">
      {DRUM_VOICES.map((v) => (
        <div className="grid-row" key={v}>
          <span className="grid-name">{v}</span>
          {s.grid[v].map((on, i) => (
            <button
              key={i}
              type="button"
              className="cell"
              data-on={on}
              data-beat={i % 4 === 0}
              data-head={head === i}
              aria-pressed={on}
              aria-label={`${v} step ${i + 1}`}
              onClick={() => app.toggleStep(v, i)}
            />
          ))}
        </div>
      ))}
    </div>
  );
}

const set = (patch: Partial<Settings>) => settings.set(patch);

export function Panel({ tab, onClose, onBonus }: { tab: Tab; onClose: () => void; onBonus: () => void }) {
  const s = useStore(settings);
  const l = useStore(live);
  const [slot, setSlot] = useState(0);
  const chord = s.chords[slot]!;

  return (
    <aside className="sheet" aria-label={`${TABS.find((t) => t.id === tab)!.label} controls`}>
      <header className="sheet-head">
        <h2>{TABS.find((t) => t.id === tab)!.label}</h2>
        <button type="button" className="sheet-close" onClick={onClose} aria-label="Close">
          ✕
        </button>
      </header>
      <div className="panel-body" role="tabpanel">
        {tab === "songs" && (
          <>
            <h3>Example songs</h3>
            <ul className="songs">
              {SONGS.map((song) => (
                <li key={song.id}>
                  <div>
                    <b>{song.name}</b>
                    <small>{song.by}</small>
                  </div>
                  <button type="button" className="btn btn-go" onClick={() => { app.playSong(song.id); onClose(); }}>
                    ▶ Play
                  </button>
                </li>
              ))}
              <li>
                <div>
                  <b>Bonus track <span className="tag">new</span></b>
                  <small>Chart-topper · 1987</small>
                </div>
                <button type="button" className="btn btn-go" onClick={onBonus}>
                  ▶ Play
                </button>
              </li>
            </ul>
            <p className="note">
              Songs load into the looper with their key and chords — every string still fits, so play along. Stop one
              with <b>Clear</b> under Beat.
            </p>
          </>
        )}

        {tab === "beat" && (
          <>
            <h3>Groove</h3>
            <Chips label="Groove" options={GROOVES} value={s.grooveId} onPick={(id) => app.setGroove(id)} />
            <StepGrid s={s} />
            <Slider label="Tempo" min={60} max={180} step={1} value={s.bpm} display={`${s.bpm}`} onChange={(bpm) => set({ bpm })} />
            <Slider label="Swing" min={0} max={0.4} value={s.swing} onChange={(swing) => set({ swing })} />
            <Slider label="Drums" value={s.drums} onChange={(drums) => set({ drums })} />
            <Toggle label="Bass line" hint="Follows the root of the sounding chord" on={s.bassOn} onChange={(bassOn) => set({ bassOn })} />
            <h3>Looper</h3>
            <p className="note">
              Press <kbd>R</kbd> to arm. Recording starts on the next 4-bar line, runs one pass, then loops. Arm again to
              overdub.
            </p>
            <div className="row">
              <button type="button" className="btn" onClick={() => app.undoLoop()} disabled={!l.layers}>
                Undo layer
              </button>
              <button type="button" className="btn" onClick={() => app.clearLoop()} disabled={!l.layers}>
                Clear {l.layers ? `(${l.layers})` : ""}
              </button>
            </div>
            <Toggle label="Tighten timing" hint="Pulls recorded notes toward the grid" on={s.quantize} onChange={(quantize) => set({ quantize })} />
          </>
        )}

        {tab === "sound" && (
          <>
            <h3>Melody</h3>
            <Chips label="Melody sound" options={LEAD_PATCHES} value={s.leadPatch} onPick={(leadPatch) => set({ leadPatch })} />
            <h3>Chords</h3>
            <Chips label="Chord sound" options={PAD_PATCHES} value={s.padPatch} onPick={(padPatch) => set({ padPatch })} />
            <Toggle label="Arpeggiate" hint="Chords ripple in sixteenths while the beat runs" on={s.arp} onChange={(arp) => set({ arp })} />
            <h3>Mix</h3>
            <Slider label="Echo" value={s.echo} onChange={(echo) => set({ echo })} />
            <Slider label="Space" value={s.space} onChange={(space) => set({ space })} />
            <Slider label="Volume" value={s.volume} onChange={(volume) => set({ volume })} />
          </>
        )}

        {tab === "chords" && (
          <>
            <h3>Progression</h3>
            <Chips label="Progression" options={PROGRESSIONS} value={s.presetId} onPick={(id) => app.setPreset(id)} />
            <h3>Edit a chord</h3>
            <div className="chips" role="group" aria-label="Chord slot">
              {s.chords.map((c, i) => (
                <button key={i} type="button" className="chip chip-wide" aria-pressed={slot === i} onClick={() => setSlot(i)}>
                  <small>{i + 1}</small> {chordName(c)}
                </button>
              ))}
            </div>
            <div className="field-row">
              <label className="field">
                <span>Root</span>
                <select value={chord.root} onChange={(e) => app.setChordAt(slot, { ...chord, root: Number(e.target.value) })}>
                  {NOTE_NAMES.map((n, i) => (
                    <option key={n} value={i}>
                      {n}
                    </option>
                  ))}
                </select>
              </label>
              <label className="field">
                <span>Quality</span>
                <select value={chord.quality} onChange={(e) => app.setChordAt(slot, { ...chord, quality: e.target.value as Quality })}>
                  {(Object.keys(QUALITIES) as Quality[]).map((q) => (
                    <option key={q} value={q}>
                      {q}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <Toggle
              label="Auto-advance"
              hint="One chord per bar while the beat runs — hold a chord to override"
              on={s.autoChords}
              onChange={(autoChords) => set({ autoChords })}
            />
            <h3>Melody lanes</h3>
            <div className="field-row">
              <label className="field">
                <span>Scale</span>
                <select value={s.scale} onChange={(e) => set({ scale: e.target.value as ScaleId })}>
                  {(Object.keys(SCALES) as ScaleId[]).map((id) => (
                    <option key={id} value={id}>
                      {SCALES[id].name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="field">
                <span>Octave</span>
                <select value={s.octave} onChange={(e) => set({ octave: Number(e.target.value) })}>
                  {[-2, -1, 0, 1, 2].map((o) => (
                    <option key={o} value={o}>
                      {o > 0 ? `+${o}` : o}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <Chips<SnapMode>
              label="Lane notes"
              options={[
                { id: "scale", name: "In key" },
                { id: "chord", name: "Chord tones" },
                { id: "chromatic", name: "Chromatic" },
              ]}
              value={s.snap}
              onPick={(snap) => set({ snap })}
            />
          </>
        )}

        {tab === "setup" && (
          <>
            <h3>Camera</h3>
            <Toggle
              label="Swap hands"
              hint="Melody on the left hand, chords on the right — also fixes a camera that reports hands reversed"
              on={s.swapHands}
              onChange={(swapHands) => set({ swapHands })}
            />
            <Slider label="Dim video" min={0} max={0.9} value={s.shade} onChange={(shade) => set({ shade })} />
            <h3>MIDI out</h3>
            <p className="note">Send what you play to a DAW or hardware synth: melody on channel 1, chords on 2, drums on 10.</p>
            <button type="button" className="btn" aria-pressed={l.midi} onClick={() => void app.toggleMidi()}>
              {l.midi ? `Connected: ${l.midiName}` : "Connect MIDI output"}
            </button>
            <h3>Session</h3>
            <div className="row">
              <button type="button" className="btn" onClick={() => void app.share()}>
                Copy share link
              </button>
              <button type="button" className="btn" onClick={() => app.reset()}>
                Reset everything
              </button>
            </div>
            <p className="note">Your setup saves in this browser automatically. The camera feed never leaves your device.</p>
          </>
        )}
      </div>
    </aside>
  );
}
