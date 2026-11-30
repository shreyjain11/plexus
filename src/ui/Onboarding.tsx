import { useEffect, useRef, useState } from "react";
import { app, live } from "../core/app";
import { useStore } from "../core/store";
import { HandGlyph, KeyGlyph, PressGlyph } from "./Glyphs";

export type InputMode = "camera" | "pointer";
type StepId = "camera" | "hands" | "note" | "slide" | "chord" | "beat" | "loop" | "done";

const ORDER: Record<InputMode, StepId[]> = {
  camera: ["camera", "hands", "note", "slide", "chord", "beat", "loop", "done"],
  pointer: ["note", "slide", "chord", "beat", "loop", "done"],
};

const TARGET: Partial<Record<StepId, string>> = {
  note: "lanes",
  slide: "lanes",
  chord: "chords",
  beat: "play",
  loop: "loop",
};

const SLIDE_GOAL = 4;

/**
 * A lesson that watches you play. Each step completes the moment you actually
 * do the thing, so nobody has to read a manual before making a sound.
 */
export function Onboarding(props: { mode: InputMode; onMode: (m: InputMode) => void; onDone: () => void }) {
  const { mode, onMode, onDone } = props;
  const l = useStore(live);
  const steps = ORDER[mode];
  const [index, setIndex] = useState(0);
  const [ok, setOk] = useState(false);
  const [count, setCount] = useState(0);
  const step = steps[Math.min(index, steps.length - 1)]!;
  const stepRef = useRef(step);
  stepRef.current = step;
  const okRef = useRef(false);
  const notes = useRef(new Set<number>());
  const timer = useRef<number | null>(null);

  const advance = () => {
    okRef.current = false;
    setOk(false);
    setCount(0);
    notes.current.clear();
    setIndex((i) => Math.min(i + 1, steps.length - 1));
  };

  const complete = () => {
    if (okRef.current) return;
    okRef.current = true;
    setOk(true);
    timer.current = window.setTimeout(advance, 1100);
  };

  useEffect(() => () => void (timer.current !== null && clearTimeout(timer.current)), []);

  // Point the stage at whatever this step is about.
  useEffect(() => {
    const target = TARGET[step] ?? "";
    document.body.dataset.coach = target;
    app.coach = target === "lanes" || target === "chords" ? target : null;
    return () => {
      delete document.body.dataset.coach;
      app.coach = null;
    };
  }, [step]);

  // Things you play.
  useEffect(
    () =>
      app.on((e) => {
        const s = stepRef.current;
        if (e.type === "note" && s === "note") complete();
        if (e.type === "note" && s === "slide") {
          notes.current.add(e.midi);
          setCount(notes.current.size);
          if (notes.current.size >= SLIDE_GOAL) complete();
        }
        if (e.type === "chord" && s === "chord") complete();
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  // Things the app reports.
  useEffect(() => {
    if (step === "camera" && l.camera === "on") complete();
    if (step === "hands" && l.hands > 0) complete();
    if (step === "beat" && l.playing) complete();
    if (step === "loop" && l.layers > 0 && l.loop === "playing") complete();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, l.camera, l.hands, l.playing, l.layers, l.loop]);

  const cam = mode === "camera";
  const failed = step === "camera" && (l.camera === "denied" || l.camera === "error");
  let glyph: React.ReactNode = null;
  let title = "";
  let body: React.ReactNode = null;

  switch (step) {
    case "camera":
      glyph = <HandGlyph still />;
      title = failed ? "No camera — no problem" : "Allow your camera";
      body = failed
        ? l.cameraMsg
        : "Say yes to the browser prompt. The video stays on this device — tracking runs right here in the tab.";
      break;
    case "hands":
      glyph = <HandGlyph still />;
      title = "Show me your hands";
      body = "Sit back until both hands fit in the frame, palms toward the camera. You'll see a skeleton lock on.";
      break;
    case "note":
      glyph = cam ? <HandGlyph finger={0} /> : <PressGlyph />;
      title = "Play a note";
      body = cam ? (
        <>With your <b>right hand</b> over the strings, touch your <b>thumb to your index finger</b>.</>
      ) : (
        <>Press any <b>string</b> — or tap a key from <kbd>A</kbd> to <kbd>L</kbd> on a keyboard.</>
      );
      break;
    case "slide":
      glyph = cam ? <HandGlyph finger={0} slide /> : <PressGlyph drag />;
      title = "Now find a melody";
      body = cam ? (
        <>Move sideways and pinch again. Every string is in key — there are no wrong notes. Raise your hand to brighten the tone.</>
      ) : (
        <>Drag across the strings. Every one is in key — there are no wrong notes. Higher on screen is brighter.</>
      );
      break;
    case "chord":
      glyph = cam ? <HandGlyph cycle left /> : <KeyGlyph label="1–4" />;
      title = "Hold a chord";
      body = cam ? (
        <>With your <b>left hand</b>, touch thumb to <b>index, middle, ring or pinky</b> — one chord per finger. Keep it closed to sustain.</>
      ) : (
        <>Hold one of the four chord pads, or keys <kbd>1</kbd>–<kbd>4</kbd>. Play strings over the top.</>
      );
      break;
    case "beat":
      glyph = <KeyGlyph label="space" />;
      title = "Bring in the band";
      body = <>Hit <kbd>Space</kbd> or the play button. Drums start, and the bass follows whatever chord you hold.</>;
      break;
    case "loop":
      glyph = <KeyGlyph label="R" />;
      title =
        l.loop === "recording" ? "Recording — play!" : l.loop === "armed" ? "Wait for the bar line…" : "Loop yourself";
      body =
        l.loop === "recording" ? (
          <>Four bars. Whatever you play now comes back around, so you can play over it.</>
        ) : l.loop === "armed" ? (
          <>Recording starts by itself on the next downbeat.</>
        ) : (
          <>Press <kbd>R</kbd> or the loop button. It records four bars of what you play, then repeats it.</>
        );
      break;
    case "done":
      glyph = cam ? <HandGlyph cycle /> : <PressGlyph drag />;
      title = "That's the whole instrument";
      body = cam ? (
        <>Extra fingers on the right hand: <b>middle</b> adds a harmony, <b>ring</b> glides, <b>pinky</b> jumps an octave. Sounds and grooves live in the dock below.</>
      ) : (
        <>Hold <kbd>Shift</kbd> for harmony, <kbd>Z</kbd>/<kbd>X</kbd> to shift octave. Sounds and grooves live in the dock below — and try the camera when you can.</>
      );
      break;
  }

  const total = steps.length - 1;
  const last = step === "done";

  return (
    <div className="coach" data-ok={ok} role="status" aria-live="polite">
      <div className="coach-glyph">{ok ? <span className="coach-tick" aria-hidden>✓</span> : glyph}</div>
      <div className="coach-text">
        <p className="coach-step">
          {last ? "You're set" : `Step ${index + 1} of ${total}`}
          {step === "slide" && !ok && <span> · {Math.min(count, SLIDE_GOAL)}/{SLIDE_GOAL} notes</span>}
        </p>
        <h2>{ok && !last ? "Nice." : title}</h2>
        <p className="coach-body">{body}</p>
        <div className="coach-foot">
          <div className="coach-dots" aria-hidden>
            {steps.slice(0, -1).map((id, i) => (
              <i key={id} data-on={i < index || last} data-now={i === index && !last} />
            ))}
          </div>
          {failed && (
            <button type="button" className="coach-btn coach-btn-main" onClick={() => { onMode("pointer"); setIndex(0); }}>
              Use mouse &amp; keys
            </button>
          )}
          {last ? (
            <button type="button" className="coach-btn coach-btn-main" onClick={onDone}>
              Start playing
            </button>
          ) : (
            <>
              {step !== "camera" && (
                <button type="button" className="coach-btn" onClick={advance}>
                  Next
                </button>
              )}
              <button type="button" className="coach-btn" onClick={onDone}>
                Skip
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
