import { app, settings } from "../core/app";
import { FINGER_TIPS, HAND_BONES, THUMB_TIP } from "../gesture/hands";
import { chordPitchClasses, mod12, noteName, pitchHue } from "../music/theory";

interface Node {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
}

interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  hue: number;
}

const INK = "244, 239, 230";
const LINK = 150;

/** Where a 0…1 expression value sits vertically on the stage. */
export const exprToY = (e: number): number => 0.12 + (1 - e) * 0.76;
export const yToExpr = (y: number): number => Math.min(1, Math.max(0, 1 - (y - 0.12) / 0.76));

/**
 * The stage painter: the note lanes, the plexus — a drifting node network
 * that ties itself to your fingertips and flares with the music — and the
 * hands themselves.
 */
export class Visuals {
  private nodes: Node[] = [];
  private sparks: Spark[] = [];
  private energy = 0;
  private w = 0;
  private h = 0;
  reducedMotion = false;

  private seed(w: number, h: number): void {
    const count = Math.round(Math.min(90, Math.max(36, (w * h) / 16000)));
    this.nodes = Array.from({ length: count }, () => ({
      x: Math.random() * w,
      y: Math.random() * h,
      vx: (Math.random() - 0.5) * 14,
      vy: (Math.random() - 0.5) * 14,
      r: 1 + Math.random() * 1.6,
    }));
  }

  draw(ctx: CanvasRenderingContext2D, w: number, h: number, dt: number): void {
    if (Math.abs(w - this.w) > 40 || Math.abs(h - this.h) > 40 || !this.nodes.length) this.seed(w, h);
    this.w = w;
    this.h = h;
    ctx.clearRect(0, 0, w, h);

    const s = settings.get();
    const lay = app.layout();
    const ladder = app.ladder;
    const now = app.engine.now;
    const level = app.engine.level();
    this.energy += (level - this.energy) * Math.min(1, dt * (level > this.energy ? 18 : 4));
    const chord = app.slot >= 0 ? s.chords[app.slot] : null;
    const chordHue = chord ? pitchHue(chord.root) : 36;
    const chordPcs = chord ? chordPitchClasses(chord) : [];

    // ---------------------------------------------------------------- lanes
    const x0 = lay.lanes[0] * w;
    const lw = ((lay.lanes[1] - lay.lanes[0]) * w) / ladder.length;
    const active = new Map<number, { y: number; hue: number; live: boolean }>();
    for (const src of app.leads.values()) {
      active.set(src.lane, { y: exprToY(src.y) * h, hue: pitchHue(src.midi), live: true });
    }
    app.ghosts = app.ghosts.filter((g) => g.t1 > now);
    for (const g of app.ghosts) {
      if (g.t0 > now) continue;
      let lane = ladder.indexOf(g.midi);
      if (lane < 0) lane = ladder.indexOf(g.midi - 12);
      if (lane < 0) continue;
      if (!g.fired) {
        g.fired = true;
        this.burst(x0 + (lane + 0.5) * lw, h * 0.5, pitchHue(g.midi), 6);
      }
      if (!active.has(lane)) active.set(lane, { y: h * 0.5, hue: pitchHue(g.midi), live: false });
    }
    for (const b of app.bursts) this.burst(x0 + (b.lane + 0.5) * lw, exprToY(b.y) * h, pitchHue(b.midi), 12);
    app.bursts.length = 0;

    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const labelSize = Math.max(9, Math.min(13, lw * 0.42));
    ctx.font = `500 ${labelSize}px "IBM Plex Mono", ui-monospace, monospace`;
    for (let i = 0; i < ladder.length; i++) {
      const midi = ladder[i]!;
      const pc = mod12(midi);
      const x = x0 + i * lw;
      const isRoot = pc === s.keyRoot;
      const inChord = chordPcs.includes(pc);
      const hit = active.get(i);

      if (inChord && !hit) {
        ctx.fillStyle = `hsla(${chordHue}, 90%, 66%, 0.07)`;
        ctx.fillRect(x + 1, 0, lw - 2, h);
      }
      if (hit) {
        const g = ctx.createLinearGradient(0, 0, 0, h);
        g.addColorStop(0, `hsla(${hit.hue}, 95%, 68%, 0)`);
        g.addColorStop(Math.min(0.98, Math.max(0.02, hit.y / h)), `hsla(${hit.hue}, 95%, 68%, ${hit.live ? 0.5 : 0.3})`);
        g.addColorStop(1, `hsla(${hit.hue}, 95%, 68%, 0.04)`);
        ctx.fillStyle = g;
        ctx.fillRect(x + 1, 0, lw - 2, h);
      }
      ctx.fillStyle = `rgba(${INK}, ${isRoot ? 0.3 : 0.1})`;
      ctx.fillRect(x, 0, 1, h);

      ctx.fillStyle = hit
        ? `hsl(${hit.hue}, 95%, 78%)`
        : `rgba(${INK}, ${isRoot ? 0.95 : inChord ? 0.7 : 0.38})`;
      ctx.fillText(noteName(midi), x + lw / 2, 20);
      if (isRoot) {
        ctx.fillStyle = `rgba(${INK}, 0.4)`;
        ctx.fillRect(x + lw * 0.3, 34, lw * 0.4, 1.5);
      }
    }
    ctx.fillStyle = `rgba(${INK}, 0.1)`;
    ctx.fillRect(x0 + ladder.length * lw, 0, 1, h);

    // ----------------------------------------------- fingertip anchor points
    const anchors: { x: number; y: number; hue: number | null }[] = [];
    for (const hand of app.hands) {
      for (const i of [THUMB_TIP, ...FINGER_TIPS]) {
        const p = app.mapVideo(hand.lm[i]!);
        anchors.push({ x: p.x * w, y: p.y * h, hue: null });
      }
    }
    for (const src of app.leads.values()) {
      anchors.push({ x: x0 + (src.lane + 0.5) * lw, y: exprToY(src.y) * h, hue: pitchHue(src.midi) });
    }

    // --------------------------------------------------------------- plexus
    const drift = this.reducedMotion ? 0.25 : 1 + this.energy * 5;
    for (const n of this.nodes) {
      n.x += n.vx * dt * drift;
      n.y += n.vy * dt * drift;
      if (n.x < -20) n.x = w + 20;
      if (n.x > w + 20) n.x = -20;
      if (n.y < -20) n.y = h + 20;
      if (n.y > h + 20) n.y = -20;
    }
    const base = 0.1 + this.energy * 0.55;
    ctx.lineWidth = 1;
    for (let i = 0; i < this.nodes.length; i++) {
      const a = this.nodes[i]!;
      for (let j = i + 1; j < this.nodes.length; j++) {
        const b = this.nodes[j]!;
        const dx = a.x - b.x;
        const dy = a.y - b.y;
        const d2 = dx * dx + dy * dy;
        if (d2 > LINK * LINK) continue;
        const k = 1 - Math.sqrt(d2) / LINK;
        ctx.strokeStyle = `hsla(${chordHue}, ${chord ? 80 : 12}%, 78%, ${k * base})`;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      }
      for (const f of anchors) {
        const d = Math.hypot(a.x - f.x, a.y - f.y);
        const reach = f.hue === null ? 170 : 240;
        if (d > reach) continue;
        const k = 1 - d / reach;
        ctx.strokeStyle =
          f.hue === null ? `rgba(${INK}, ${k * 0.5})` : `hsla(${f.hue}, 95%, 70%, ${k * 0.8})`;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(f.x, f.y);
        ctx.stroke();
      }
      ctx.fillStyle = `rgba(${INK}, ${0.3 + this.energy * 0.6})`;
      ctx.beginPath();
      ctx.arc(a.x, a.y, a.r * (1 + this.energy * 1.4), 0, Math.PI * 2);
      ctx.fill();
    }

    // --------------------------------------------------------------- sparks
    this.sparks = this.sparks.filter((p) => p.life > 0);
    for (const p of this.sparks) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 1 - dt * 2.2;
      p.vy *= 1 - dt * 2.2;
      p.life -= dt * 1.5;
      ctx.fillStyle = `hsla(${p.hue}, 95%, 72%, ${Math.max(0, p.life)})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 1 + p.life * 2.6, 0, Math.PI * 2);
      ctx.fill();
    }

    // ----------------------------------------------- played-note indicators
    for (const src of app.leads.values()) {
      const x = x0 + (src.lane + 0.5) * lw;
      const y = exprToY(src.y) * h;
      const hue = pitchHue(src.midi);
      ctx.strokeStyle = `hsl(${hue}, 95%, 72%)`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(x, y, 15, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = `hsla(${hue}, 95%, 72%, 0.2)`;
      ctx.fill();
      ctx.font = `600 15px "Space Grotesk Variable", system-ui, sans-serif`;
      ctx.fillStyle = `rgb(${INK})`;
      ctx.fillText(noteName(src.midi, true), x, y - 32);
    }

    // ---------------------------------------------------------------- hands
    const leadSide = s.swapHands ? "left" : "right";
    for (const hand of app.hands) {
      const pts = hand.lm.map((p) => {
        const q = app.mapVideo(p);
        return { x: q.x * w, y: q.y * h };
      });
      ctx.lineCap = "round";
      ctx.lineWidth = 5;
      ctx.strokeStyle = "rgba(7, 8, 11, 0.45)";
      this.bones(ctx, pts);
      ctx.lineWidth = 1.6;
      ctx.strokeStyle = `rgba(${INK}, 0.9)`;
      this.bones(ctx, pts);
      for (const p of pts) {
        ctx.fillStyle = `rgb(${INK})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 2.4, 0, Math.PI * 2);
        ctx.fill();
      }
      if (hand.touch >= 0) {
        const tip = pts[FINGER_TIPS[hand.touch]!]!;
        const thumb = pts[THUMB_TIP]!;
        const hue = hand.side === leadSide ? 36 : chordHue;
        ctx.strokeStyle = `hsl(${hue}, 95%, 70%)`;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc((tip.x + thumb.x) / 2, (tip.y + thumb.y) / 2, 13, 0, Math.PI * 2);
        ctx.stroke();
      }
      const wrist = pts[0]!;
      ctx.font = `500 10px "IBM Plex Mono", ui-monospace, monospace`;
      ctx.fillStyle = `rgba(${INK}, 0.7)`;
      ctx.fillText(hand.side === leadSide ? "MELODY" : "CHORDS", wrist.x, wrist.y + 22);
    }

    // ---------------------------------------------------------------- scope
    const wave = app.engine.waveform();
    ctx.strokeStyle = `hsla(${chordHue}, ${chord ? 85 : 10}%, 74%, ${0.25 + this.energy * 0.6})`;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    const mid = h - 34;
    const stepX = w / 255;
    for (let i = 0; i < 256; i++) {
      const y = mid + wave[i * 4]! * 46;
      if (i === 0) ctx.moveTo(0, y);
      else ctx.lineTo(i * stepX, y);
    }
    ctx.stroke();
  }

  private bones(ctx: CanvasRenderingContext2D, pts: { x: number; y: number }[]): void {
    ctx.beginPath();
    for (const [a, b] of HAND_BONES) {
      ctx.moveTo(pts[a]!.x, pts[a]!.y);
      ctx.lineTo(pts[b]!.x, pts[b]!.y);
    }
    ctx.stroke();
  }

  private burst(x: number, y: number, hue: number, count: number): void {
    if (this.reducedMotion) count = Math.min(count, 3);
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = 60 + Math.random() * 220;
      this.sparks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0.6 + Math.random() * 0.5, hue });
    }
    if (this.sparks.length > 400) this.sparks.splice(0, this.sparks.length - 400);
  }
}
