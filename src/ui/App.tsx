import { useEffect, useRef, useState } from "react";
import { app, live, settings } from "../core/app";
import { useStore } from "../core/store";
import { NOTE_NAMES, SCALES, pitchHue } from "../music/theory";
import { Panel, type Tab } from "./Panel";
import { Stage } from "./Stage";

function Guide() {
  return (
    <div className="guide">
      <section>
        <h3>Melody hand</h3>
        <p>
          Move sideways to choose a note, touch <b>thumb to index</b> to play it. Raise the hand to brighten the tone
          and bring in vibrato.
        </p>
        <ul>
          <li><b>Middle</b> adds a harmony</li>
          <li><b>Ring</b> glides between notes</li>
          <li><b>Pinky</b> jumps an octave up</li>
        </ul>
      </section>
      <section>
        <h3>Chord hand</h3>
        <p>
          Touch thumb to <b>index, middle, ring or pinky</b> to hold chords 1–4. Raise the hand to open the filter;
          tilt the wrist for more space.
        </p>
      </section>
      <section>
        <h3>No camera</h3>
        <p>
          Press and drag on the lanes, hold the chord tiles. Or use keys: <kbd>A</kbd>–<kbd>'</kbd> melody,{" "}
          <kbd>1</kbd>–<kbd>4</kbd> chords, <kbd>Space</kbd> beat, <kbd>R</kbd> loop, <kbd>Z</kbd>/<kbd>X</kbd> octave,{" "}
          <kbd>T</kbd> tap tempo. <kbd>Shift</kbd> adds harmony.
        </p>
      </section>
    </div>
  );
}

export function App() {
  const s = useStore(settings);
  const l = useStore(live);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [tab, setTab] = useState<Tab>("beat");
  const [panelOpen, setPanelOpen] = useState(() => window.innerWidth > 1100);
  const [help, setHelp] = useState(false);

  // The whole interface takes its accent from the chord that is sounding.
  useEffect(() => {
    const chord = l.chordSlot >= 0 ? s.chords[l.chordSlot] : null;
    document.documentElement.style.setProperty("--hue", String(chord ? pitchHue(chord.root) : 36));
  }, [l.chordSlot, s.chords]);

  useEffect(() => {
    const typing = (t: EventTarget | null) =>
      t instanceof HTMLElement && (t.tagName === "SELECT" || t.tagName === "TEXTAREA" || (t.tagName === "INPUT" && (t as HTMLInputElement).type !== "range" && (t as HTMLInputElement).type !== "checkbox"));
    const down = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || typing(e.target)) return;
      if (e.key === "Escape") {
        setHelp(false);
        return;
      }
      if (e.key === "?") {
        setHelp((h) => !h);
        return;
      }
      if (!live.get().started) return;
      // Space on a focused button should still press the button.
      if (e.key === " " && e.target instanceof HTMLButtonElement) return;
      if (app.keyDown(e.key, e.shiftKey, e.repeat)) e.preventDefault();
    };
    const up = (e: KeyboardEvent) => app.keyUp(e.key);
    const blur = () => app.releaseAll();
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", blur);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", blur);
    };
  }, []);

  const camOn = l.camera === "on" || l.camera === "loading";
  const toggleCamera = () => {
    if (camOn) app.disableCamera();
    else if (videoRef.current) void app.enableCamera(videoRef.current);
  };

  const loopLabel =
    l.loop === "armed" ? "Armed" : l.loop === "recording" ? "Recording" : l.layers ? `Loop · ${l.layers}` : "Loop";

  return (
    <div className="app" data-panel={panelOpen}>
      <header className="bar">
        <div className="brand">
          <svg viewBox="0 0 32 32" width="22" height="22" aria-hidden>
            <g stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" opacity=".6" fill="none">
              <path d="M6 23 L14 7 L26 13 L20 26 Z M14 7 L20 26 M6 23 L26 13" />
            </g>
            <circle cx="6" cy="23" r="2.8" className="brand-dot" />
            <circle cx="14" cy="7" r="2.8" fill="currentColor" />
            <circle cx="26" cy="13" r="2.8" fill="currentColor" />
            <circle cx="20" cy="26" r="2.8" fill="currentColor" />
          </svg>
          <span>plexus</span>
        </div>

        <label className="key">
          <span className="sr">Key</span>
          <select value={s.keyRoot} onChange={(e) => app.setKey(Number(e.target.value))}>
            {NOTE_NAMES.map((n, i) => (
              <option key={n} value={i}>
                {n}
              </option>
            ))}
          </select>
          <span className="key-scale">{SCALES[s.scale].name}</span>
        </label>

        <div className="transport">
          <button type="button" className="tbtn tbtn-main" aria-pressed={l.playing} onClick={() => app.togglePlay()}>
            <span className="glyph" aria-hidden>{l.playing ? "■" : "▶"}</span>
            Beat
          </button>
          <button type="button" className="tbtn" data-state={l.loop} aria-pressed={l.loop !== "idle"} onClick={() => app.toggleLoop()}>
            <span className="glyph dot" aria-hidden />
            {loopLabel}
          </button>
          <button type="button" className="tbtn" aria-pressed={l.autoplay} onClick={() => app.toggleAutoplay()}>
            <span className="glyph" aria-hidden>✦</span>
            Autoplay
          </button>
          <button type="button" className="tbtn tbtn-bpm" onClick={() => app.tapTempo()} title="Tap to set the tempo">
            <b>{s.bpm}</b> bpm
          </button>
        </div>

        <div className="tools">
          {l.takeUrl && !l.taking && (
            <a className="tbtn" href={l.takeUrl} download="plexus-take.webm">
              ↓ Take
            </a>
          )}
          <button type="button" className="tbtn" data-state={l.taking ? "recording" : "idle"} aria-pressed={l.taking} onClick={() => void app.toggleTake()}>
            <span className="glyph dot" aria-hidden />
            {l.taking ? "Stop" : "Record"}
          </button>
          <button type="button" className="tbtn" aria-pressed={camOn} onClick={toggleCamera}>
            {l.camera === "loading" ? "Camera…" : "Camera"}
          </button>
          <button type="button" className="tbtn" aria-pressed={panelOpen} onClick={() => setPanelOpen((o) => !o)}>
            Controls
          </button>
          <button type="button" className="tbtn tbtn-icon" onClick={() => setHelp(true)} aria-label="How to play">
            ?
          </button>
        </div>
      </header>

      <main className="main">
        <Stage videoRef={videoRef} />
        {panelOpen && <Panel tab={tab} onTab={setTab} onClose={() => setPanelOpen(false)} />}
      </main>

      {!l.started && (
        <div className="overlay">
          <div className="intro">
            <p className="eyebrow">plexus · an instrument made of air</p>
            <h1>Play music with your hands.</h1>
            <p className="lede">
              Melody in one hand, chords in the other, drums, bass and a looper underneath. Every note lands in key.
              It all runs in this tab — your camera feed never leaves your device.
            </p>
            <div className="intro-actions">
              <button
                type="button"
                className="cta"
                onClick={() => {
                  if (videoRef.current) void app.enableCamera(videoRef.current);
                  app.togglePlay(true);
                }}
              >
                Start with camera
              </button>
              <button
                type="button"
                className="cta cta-ghost"
                onClick={() => {
                  void app.start();
                  app.togglePlay(true);
                }}
              >
                Use mouse, touch or keys
              </button>
              <button type="button" className="cta cta-ghost" onClick={() => app.toggleAutoplay()}>
                Just listen
              </button>
            </div>
            <Guide />
          </div>
        </div>
      )}

      {help && l.started && (
        <div className="overlay" onClick={() => setHelp(false)}>
          <div className="intro" role="dialog" aria-label="How to play" onClick={(e) => e.stopPropagation()}>
            <p className="eyebrow">how to play</p>
            <Guide />
            <div className="intro-actions">
              <button type="button" className="cta" onClick={() => setHelp(false)}>
                Got it
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
