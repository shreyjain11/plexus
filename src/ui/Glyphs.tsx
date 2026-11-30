import { useEffect, useState } from "react";
import { HAND_BONES } from "../gesture/hands";

type P = [number, number];

/** An open right hand as the mirror shows it, on a 100 × 124 canvas. */
const OPEN: P[] = [
  [50, 114],
  [36, 102], [24, 88], [16, 74], [10, 60],
  [36, 68], [33, 48], [31, 34], [30, 22],
  [48, 64], [48, 42], [48, 26], [48, 12],
  [60, 67], [62, 47], [63, 33], [64, 21],
  [71, 74], [76, 59], [79, 48], [81, 38],
];

/** Where the thumb meets each finger. */
const MEET: P[] = [[30, 58], [41, 60], [52, 64], [62, 70]];

const lerp = (a: P, b: P, t: number): P => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];

function pose(finger: number, t: number): P[] {
  const pts = OPEN.map((p) => [...p] as P);
  const meet = MEET[finger]!;
  const tip = 8 + finger * 4;
  pts[4] = lerp(OPEN[4]!, meet, t);
  pts[3] = lerp(OPEN[3]!, lerp(OPEN[2]!, meet, 0.55), t);
  pts[tip] = lerp(OPEN[tip]!, meet, t);
  pts[tip - 1] = lerp(OPEN[tip - 1]!, lerp(OPEN[tip - 2]!, meet, 0.5), t);
  return pts;
}

function useClock(running = true): number {
  const [t, setT] = useState(0);
  useEffect(() => {
    if (!running || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let raf = 0;
    const start = performance.now();
    const loop = (now: number) => {
      setT(Math.max(0, (now - start) / 1000)); // rAF timestamps can predate `start`
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [running]);
  return t;
}

/**
 * The gesture, drawn the way the tracker sees it: a skeleton whose thumb
 * closes onto one finger. `finger` 0 = index … 3 = pinky; `cycle` walks all four.
 */
export function HandGlyph(props: { finger?: number; cycle?: boolean; left?: boolean; slide?: boolean; still?: boolean }) {
  const { finger = 0, cycle = false, left = false, slide = false, still = false } = props;
  const clock = useClock(!still);
  const period = 1.5;
  const f = cycle ? Math.floor(clock / period) % 4 : finger;
  const phase = (clock % period) / period;
  // Close, hold, release.
  const t = still ? 1 : phase < 0.25 ? phase / 0.25 : phase < 0.7 ? 1 : 1 - (phase - 0.7) / 0.3;
  const ease = t * t * (3 - 2 * t);
  const pts = pose(f, ease);
  const dx = slide ? Math.sin(clock * 2.2) * 14 : 0;
  const meet = pts[4]!;
  return (
    <svg viewBox="-18 0 136 124" className="glyph-hand" aria-hidden>
      <g transform={`translate(${left ? 100 - dx : dx} 0) scale(${left ? -1 : 1} 1)`}>
        <g className="glyph-bones">
          {HAND_BONES.map(([a, b], i) => (
            <line key={i} x1={pts[a]![0]} y1={pts[a]![1]} x2={pts[b]![0]} y2={pts[b]![1]} />
          ))}
        </g>
        {pts.map((p, i) => (
          <circle key={i} cx={p[0]} cy={p[1]} r={i % 4 === 0 && i > 0 ? 2.8 : 1.7} className="glyph-joint" />
        ))}
        <circle cx={meet[0]} cy={meet[1]} r={3 + ease * 5} className="glyph-touch" style={{ opacity: ease }} />
        <circle cx={meet[0]} cy={meet[1]} r={8 + ease * 9} className="glyph-ring" style={{ opacity: ease * 0.6 }} />
      </g>
    </svg>
  );
}

/** Mouse / touch version: a finger pressing (or dragging across) the strings. */
export function PressGlyph({ drag = false }: { drag?: boolean }) {
  const clock = useClock();
  const strings = [18, 34, 50, 66, 82];
  const x = drag ? 50 + Math.sin(clock * 2) * 34 : 50;
  const down = drag ? 1 : (clock % 1.4) / 1.4 < 0.6 ? 1 : 0;
  const hit = strings.reduce((best, s) => (Math.abs(s - x) < Math.abs(best - x) ? s : best), strings[0]!);
  return (
    <svg viewBox="0 0 100 124" className="glyph-hand" aria-hidden>
      {strings.map((s) => (
        <line key={s} x1={s} y1={10} x2={s} y2={114} className={down && s === hit ? "glyph-string on" : "glyph-string"} />
      ))}
      <circle cx={x} cy={62} r={down ? 7 : 5} className="glyph-touch" style={{ opacity: down ? 1 : 0.4 }} />
      <circle cx={x} cy={62} r={15} className="glyph-ring" style={{ opacity: down ? 0.6 : 0 }} />
    </svg>
  );
}

export function KeyGlyph({ label }: { label: string }) {
  return (
    <div className="glyph-key" aria-hidden>
      <span>{label}</span>
    </div>
  );
}
