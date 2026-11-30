import { useEffect, useRef } from "react";
import { app, live, settings, type LeadMode } from "../core/app";
import { useStore } from "../core/store";
import { chordName, pitchHue, roman } from "../music/theory";
import { Visuals, yToExpr } from "./visuals";

const FINGERS = ["index", "middle", "ring", "pinky"];

export function Stage(props: {
  videoRef: React.RefObject<HTMLVideoElement | null>;
  /** Hide the passive hints while the tutorial is talking. */
  quiet?: boolean;
  children?: React.ReactNode;
}) {
  const { videoRef, quiet = false, children } = props;
  const s = useStore(settings);
  const l = useStore(live);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const wrapRef = useRef<HTMLDivElement | null>(null);

  // Paint loop + the video→stage mapping (the video is object-fit: cover).
  useEffect(() => {
    const canvas = canvasRef.current!;
    const wrap = wrapRef.current!;
    const ctx = canvas.getContext("2d")!;
    const vis = new Visuals();
    const motion = matchMedia("(prefers-reduced-motion: reduce)");
    vis.reducedMotion = motion.matches;
    const onMotion = () => (vis.reducedMotion = motion.matches);
    motion.addEventListener("change", onMotion);

    let w = 0;
    let h = 0;
    const fit = () => {
      const r = wrap.getBoundingClientRect();
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      w = r.width;
      h = r.height;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(wrap);

    app.mapVideo = (p) => {
      const v = videoRef.current;
      const vw = v?.videoWidth || 16;
      const vh = v?.videoHeight || 9;
      if (!w || !h) return p;
      const scale = Math.max(w / vw, h / vh);
      const dw = vw * scale;
      const dh = vh * scale;
      return { x: ((w - dw) / 2 + p.x * dw) / w, y: ((h - dh) / 2 + p.y * dh) / h };
    };

    let raf = 0;
    let last = performance.now();
    const loop = (t: number) => {
      const dt = Math.min(0.05, (t - last) / 1000);
      last = t;
      if (w > 0 && h > 0) vis.draw(ctx, w, h, dt);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      motion.removeEventListener("change", onMotion);
    };
  }, [videoRef]);

  const lay = app.layout();

  const laneCoords = (e: React.PointerEvent): { x: number; y: number } | null => {
    const r = wrapRef.current!.getBoundingClientRect();
    const nx = (e.clientX - r.left) / r.width;
    const ny = (e.clientY - r.top) / r.height;
    return { x: (nx - lay.lanes[0]) / (lay.lanes[1] - lay.lanes[0]), y: yToExpr(ny) };
  };

  const onDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const p = laneCoords(e);
    if (!p || p.x < 0 || p.x > 1) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const mode: LeadMode = e.shiftKey ? "harmony" : e.altKey ? "glide" : e.button === 2 ? "high" : "note";
    app.leadDown(`ptr:${e.pointerId}`, p.x, p.y, mode);
  };
  const onMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const p = laneCoords(e);
    if (!p) return;
    app.leadMove(`ptr:${e.pointerId}`, p.x, p.y);
    if (live.get().camera !== "on" && e.pointerType === "mouse") app.cursor = p;
  };
  const onLeave = () => {
    if (live.get().camera !== "on") app.cursor = null;
  };
  const onUp = (e: React.PointerEvent<HTMLCanvasElement>) => app.leadUp(`ptr:${e.pointerId}`);

  const cellH = (lay.chordY[1] - lay.chordY[0]) / 4;

  return (
    <div className="stage" ref={wrapRef}>
      <video ref={videoRef} className="stage-video" data-on={l.camera === "on"} muted playsInline aria-hidden />
      <div className="stage-shade" style={{ opacity: l.camera === "on" ? s.shade : 0 }} />
      <canvas
        ref={canvasRef}
        className="stage-canvas"
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
        onPointerLeave={onLeave}
        onContextMenu={(e) => e.preventDefault()}
        aria-label="Melody strings. Press and drag to play, or use the A–L keys."
      />
      {s.chords.map((c, i) => {
        const on = l.chordSlot === i;
        const hue = pitchHue(c.root);
        return (
          <button
            key={i}
            type="button"
            className="chord-cell"
            data-on={on}
            style={
              {
                left: `${lay.chords[0] * 100}%`,
                width: `${(lay.chords[1] - lay.chords[0]) * 100}%`,
                top: `${(lay.chordY[0] + i * cellH) * 100}%`,
                height: `calc(${cellH * 100}% - 8px)`,
                "--h": hue,
              } as React.CSSProperties
            }
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              app.chordDown(`ptr:${e.pointerId}`, i);
            }}
            onPointerUp={(e) => app.chordUp(`ptr:${e.pointerId}`)}
            onPointerCancel={(e) => app.chordUp(`ptr:${e.pointerId}`)}
            onContextMenu={(e) => e.preventDefault()}
            aria-label={`Chord ${i + 1}: ${chordName(c)}. Hold to play.`}
          >
            <span className="chord-num">{i + 1}</span>
            <span className="chord-main">
              <span className="chord-name">{chordName(c)}</span>
              <span className="chord-meta">
                {roman(c, s.keyRoot)} · {FINGERS[i]}
              </span>
            </span>
          </button>
        );
      })}
      {!quiet && l.camera === "loading" && <div className="stage-note">Starting camera and loading the hand model…</div>}
      {!quiet && (l.camera === "denied" || l.camera === "error") && (
        <div className="stage-note" role="alert">
          {l.cameraMsg}
        </div>
      )}
      {!quiet && l.camera === "on" && l.hands === 0 && (
        <div className="stage-note">Raise your hands into frame — touch thumb to a fingertip to play</div>
      )}
      {children}
      {l.toast && (
        <div className="toast" role="status">
          {l.toast}
        </div>
      )}
    </div>
  );
}
