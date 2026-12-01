import { useEffect, useRef, useState } from "react";
import { app, live, settings } from "../core/app";
import { useStore } from "../core/store";
import { NOTE_NAMES, SCALES, chordName, pitchHue } from "../music/theory";
import { HandGlyph, KeyGlyph } from "./Glyphs";
import { Onboarding, type InputMode } from "./Onboarding";
import { Panel, TABS, type Tab } from "./Panel";
import { Stage } from "./Stage";

const TOURED = "plexus.toured";

function seenTour(): boolean {
  try {
    return localStorage.getItem(TOURED) === "1";
  } catch {
    return false;
  }
}

function Mark() {
  return (
    <svg viewBox="0 0 32 32" width="22" height="22" aria-hidden>
      <g stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" opacity=".55" fill="none">
        <path d="M6 23 L14 7 L26 13 L20 26 Z M14 7 L20 26 M6 23 L26 13" />
      </g>
      <circle cx="6" cy="23" r="3" className="mark-dot" />
      <circle cx="14" cy="7" r="3" fill="currentColor" />
      <circle cx="26" cy="13" r="3" fill="currentColor" />
      <circle cx="20" cy="26" r="3" fill="currentColor" />
    </svg>
  );
}

/** The loop button's ring tracks where you are in the four bars. */
function LoopRing() {
  const ref = useRef<SVGCircleElement | null>(null);
  useEffect(() => {
    let raf = 0;
    const loop = () => {
      ref.current?.setAttribute("stroke-dashoffset", String(138.2 * (1 - app.loopPhase())));
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);
  return (
    <svg viewBox="0 0 52 52" className="ring" aria-hidden>
      <circle cx="26" cy="26" r="22" className="ring-track" />
      <circle ref={ref} cx="26" cy="26" r="22" className="ring-fill" strokeDasharray="138.2" strokeDashoffset="138.2" />
    </svg>
  );
}

function Cheatsheet() {
  return (
    <div className="cheat">
      <section>
        <h3>Right hand · melody</h3>
        <div className="cheat-row">
          {[
            ["Index", "play"],
            ["Middle", "+ harmony"],
            ["Ring", "glide"],
            ["Pinky", "octave up"],
          ].map(([finger, what], i) => (
            <figure key={finger}>
              <HandGlyph finger={i} />
              <figcaption>
                <b>{finger}</b>
                {what}
              </figcaption>
            </figure>
          ))}
        </div>
        <p>Sideways picks the string. Higher is brighter, with vibrato at the top.</p>
      </section>
      <section>
        <h3>Left hand · chords</h3>
        <div className="cheat-row">
          <figure>
            <HandGlyph cycle left />
            <figcaption>
              <b>Any finger</b>chords 1–4
            </figcaption>
          </figure>
          <p className="cheat-side">
            Hold the touch to sustain. Raise the hand to open the filter; tilt the wrist for more space.
          </p>
        </div>
      </section>
      <section>
        <h3>Keys</h3>
        <dl className="keys">
          <dt><kbd>A</kbd>–<kbd>'</kbd></dt><dd>strings</dd>
          <dt><kbd>1</kbd>–<kbd>4</kbd></dt><dd>chords</dd>
          <dt><kbd>Shift</kbd></dt><dd>harmony</dd>
          <dt><kbd>Space</kbd></dt><dd>beat</dd>
          <dt><kbd>R</kbd></dt><dd>loop</dd>
          <dt><kbd>⌫</kbd></dt><dd>undo layer</dd>
          <dt><kbd>Z</kbd> <kbd>X</kbd></dt><dd>octave</dd>
          <dt><kbd>T</kbd></dt><dd>tap tempo</dd>
        </dl>
      </section>
    </div>
  );
}

export function App() {
  const s = useStore(settings);
  const l = useStore(live);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [tab, setTab] = useState<Tab | null>(null);
  const [help, setHelp] = useState(false);
  const [tour, setTour] = useState<InputMode | null>(null);
  const [bonus, setBonus] = useState(false);

  // The whole interface takes its accent from the chord that is sounding.
  const chord = l.chordSlot >= 0 ? s.chords[l.chordSlot] : null;
  useEffect(() => {
    document.documentElement.style.setProperty("--hue", String(chord ? pitchHue(chord.root) : 68));
  }, [chord]);

  useEffect(() => {
    const typing = (t: EventTarget | null) =>
      t instanceof HTMLElement &&
      (t.tagName === "SELECT" ||
        t.tagName === "TEXTAREA" ||
        (t instanceof HTMLInputElement && t.type !== "range" && t.type !== "checkbox"));
    const down = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || typing(e.target)) return;
      if (e.key === "Escape") {
        setHelp(false);
        setTab(null);
        setBonus(false);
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

  const begin = (mode: InputMode) => {
    void app.start();
    if (mode === "camera" && videoRef.current) void app.enableCamera(videoRef.current);
    if (seenTour()) app.togglePlay(true);
    else setTour(mode);
  };

  const endTour = () => {
    setTour(null);
    try {
      localStorage.setItem(TOURED, "1");
    } catch {
      /* private mode — the tour simply shows again next visit */
    }
  };

  const replay = () => {
    setHelp(false);
    setTab(null);
    app.togglePlay(false);
    app.clearLoop();
    setTour(l.camera === "on" ? "camera" : "pointer");
  };

  const loopText =
    l.loop === "armed" ? "armed" : l.loop === "recording" ? "rec" : l.layers ? `${l.layers} layer${l.layers > 1 ? "s" : ""}` : "loop";

  return (
    <div className="app" data-started={l.started}>
      <header className="top">
        <div className="brand">
          <Mark />
          <span>plexus</span>
        </div>

        <div className="lcd" aria-live="off">
          <label className="lcd-key">
            <span className="sr">Key</span>
            <select value={s.keyRoot} onChange={(e) => app.setKey(Number(e.target.value))}>
              {NOTE_NAMES.map((n, i) => (
                <option key={n} value={i}>
                  {n}
                </option>
              ))}
            </select>
          </label>
          <span className="lcd-dim">{SCALES[s.scale].name}</span>
          <span className="lcd-chord" data-on={chord !== null && chord !== undefined}>
            {chord ? chordName(chord) : "—"}
          </span>
        </div>

        <div className="tools">
          {l.takeUrl && !l.taking && (
            <a className="hbtn" href={l.takeUrl} download="plexus-take.webm">
              ↓ Save take
            </a>
          )}
          <button type="button" className="hbtn" data-rec={l.taking} aria-pressed={l.taking} onClick={() => void app.toggleTake()}>
            <i className="led" />
            {l.taking ? "Stop" : "Rec"}
          </button>
          <button type="button" className="hbtn" aria-pressed={camOn} onClick={toggleCamera}>
            <i className="led" />
            {l.camera === "loading" ? "Camera…" : "Camera"}
          </button>
          <button type="button" className="hbtn hbtn-sq" onClick={() => setHelp(true)} aria-label="How to play">
            ?
          </button>
        </div>
      </header>

      <Stage videoRef={videoRef} quiet={tour !== null}>
        {tab && l.started && (
          <Panel
            tab={tab}
            onClose={() => setTab(null)}
            onBonus={() => {
              // Silence the instrument: the guest performer needs the room.
              app.togglePlay(false);
              app.releaseAll();
              setTab(null);
              setBonus(true);
            }}
          />
        )}
        {tour && <Onboarding key={tour} mode={tour} onMode={setTour} onDone={endTour} />}
      </Stage>

      <footer className="dock">
        <div className="dock-go">
          <button
            type="button"
            className="round round-play"
            aria-pressed={l.playing}
            aria-label={l.playing ? "Stop the beat" : "Start the beat"}
            onClick={() => app.togglePlay()}
          >
            {l.playing ? (
              <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden><rect x="4" y="4" width="12" height="12" rx="1.5" fill="currentColor" /></svg>
            ) : (
              <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden><path d="M6 3.5v13l11-6.5z" fill="currentColor" /></svg>
            )}
          </button>
          <button
            type="button"
            className="round round-loop"
            data-state={l.loop}
            aria-pressed={l.loop !== "idle"}
            aria-label={`Looper: ${loopText}`}
            onClick={() => app.toggleLoop()}
          >
            <LoopRing />
            <i className="round-dot" />
          </button>
          <div className="readout">
            <span className="readout-label">{loopText}</span>
            <div className="bpm">
              <button type="button" aria-label="Slower" onClick={() => settings.set({ bpm: Math.max(60, s.bpm - 1) })}>−</button>
              <button type="button" className="bpm-num" title="Tap to set the tempo" onClick={() => app.tapTempo()}>
                {s.bpm}
              </button>
              <button type="button" aria-label="Faster" onClick={() => settings.set({ bpm: Math.min(180, s.bpm + 1) })}>+</button>
            </div>
          </div>
        </div>

        <nav className="dock-tabs" aria-label="Controls">
          {TABS.map((t) => (
            <button key={t.id} type="button" className="dtab" aria-pressed={tab === t.id} onClick={() => setTab(tab === t.id ? null : t.id)}>
              {t.label}
            </button>
          ))}
        </nav>

        <button type="button" className="hbtn dock-auto" aria-pressed={l.autoplay} onClick={() => app.toggleAutoplay()}>
          <i className="led" />
          Autoplay
        </button>
      </footer>

      {!l.started && (
        <div className="intro">
          <div className="intro-inner">
            <p className="dateline">
              <Mark /> plexus — an instrument made of air
            </p>
            <h1>
              Play
              <br />
              the <em>air.</em>
            </h1>
            <p className="lede">
              Your webcam turns two hands into a band. One plays melody on strings of light, the other holds chords,
              and drums, bass and a looper fall in underneath.
            </p>
            <div className="intro-actions">
              <button type="button" className="cta" onClick={() => begin("camera")}>
                Use my camera
                <span aria-hidden>→</span>
              </button>
              <button type="button" className="cta cta-ghost" onClick={() => begin("pointer")}>
                Mouse &amp; keys instead
              </button>
              <button type="button" className="cta cta-text" onClick={() => app.toggleAutoplay()}>
                Just listen
              </button>
            </div>
            <ol className="intro-steps">
              <li><b>01</b>Allow the camera</li>
              <li><b>02</b>Learn it in a minute</li>
              <li><b>03</b>Loop yourself</li>
            </ol>
          </div>
          <p className="intro-foot">Runs in this tab · video never leaves your device · no account</p>
        </div>
      )}

      {bonus && (
        <div className="modal" onClick={() => setBonus(false)}>
          <div className="modal-card bonus" role="dialog" aria-label="Bonus track" onClick={(e) => e.stopPropagation()}>
            <header className="sheet-head">
              <h2>You just got rickrolled.</h2>
              <button type="button" className="sheet-close" onClick={() => setBonus(false)} aria-label="Close">
                ✕
              </button>
            </header>
            <div className="bonus-frame">
              <iframe
                src="https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?autoplay=1&rel=0"
                title="Bonus track"
                allow="autoplay; encrypted-media; picture-in-picture"
                allowFullScreen
              />
            </div>
            <div className="modal-foot">
              <span className="note">Pass it on — send a friend to Songs → Bonus track.</span>
              <button type="button" className="cta cta-small" onClick={() => setBonus(false)}>
                Fair enough
              </button>
            </div>
          </div>
        </div>
      )}

      {help && l.started && (
        <div className="modal" onClick={() => setHelp(false)}>
          <div className="modal-card" role="dialog" aria-label="How to play" onClick={(e) => e.stopPropagation()}>
            <header className="sheet-head">
              <h2>How to play</h2>
              <button type="button" className="sheet-close" onClick={() => setHelp(false)} aria-label="Close">
                ✕
              </button>
            </header>
            <Cheatsheet />
            <div className="modal-foot">
              <button type="button" className="cta cta-small" onClick={replay}>
                Replay the tutorial
              </button>
              <KeyGlyph label="?" />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
