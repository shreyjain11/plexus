import { app, live, settings } from "../core/app";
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

const INK = "244, 240, 232";
const LINK = 140;
const TOP = 46;
const SEGMENTS = 28;

/** Where a 0…1 expression value sits vertically on the stage. */
export const exprToY = (e: number): number => 0.12 + (1 - e) * 0.76;
export const yToExpr = (y: number): number => Math.min(1, Math.max(0, 1 - (y - 0.12) / 0.76));

/**
 * The stage painter. Every note of the scale is a string of light: it rings
 * when played, glows in the colour of its pitch, and brightens when it
 * belongs to the chord that is sounding. Behind the strings drifts the
 * plexus — a node network that ties itself to your fingertips.
 */
export class Visuals {
  private nodes: Node[] = [];
  private sparks: Spark[] = [];
  private energy = 0;
  private w = 0;
  private h = 0;
  private time = 0;
  /** Per-string ring amplitude (0…1) and the hue it was last struck with. */
  private amp: number[] = [];
  private hue: number[] = [];
  private idle = 0;
  reducedMotion = false;

  private seed(w: number, h: number): void {
    const count = Math.round(Math.min(64, Math.max(24, (w * h) / 26000)));
    this.nodes = Array.from({ length: count }, () => ({
      x: Math.random() * w,
      y: Math.random() * h,
      vx: (Math.random() - 0.5) * 12,
      vy: (Math.random() - 0.5) * 12,
      r: 0.8 + Math.random() * 1.4,
    }));
  }

  draw(ctx: CanvasRenderingContext2D, w: number, h: number, dt: number): void {
    if (Math.abs(w - this.w) > 40 || Math.abs(h - this.h) > 40 || !this.nodes.length) this.seed(w, h);
    this.w = w;
    this.h = h;
    this.time += dt;
    ctx.clearRect(0, 0, w, h);

    const s = settings.get();
    const lay = app.layout();
    const ladder = app.ladder;
    const n = ladder.length;
    const now = app.engine.now;
    const level = app.engine.level();
    this.energy += (level - this.energy) * Math.min(1, dt * (level > this.energy ? 18 : 4));
    const chord = app.slot >= 0 ? s.chords[app.slot] : null;
    const accent = chord ? pitchHue(chord.root) : 68;
    const chordPcs = chord ? chordPitchClasses(chord) : [];
    const motion = this.reducedMotion ? 0.3 : 1;

    if (this.amp.length !== n) {
      this.amp = new Array<number>(n).fill(0);
      this.hue = new Array<number>(n).fill(accent);
    }

    const x0 = lay.lanes[0] * w;
    const lw = ((lay.lanes[1] - lay.lanes[0]) * w) / n;
    const cx = (lane: number): number => x0 + (lane + 0.5) * lw;

    // ------------------------------------------------- what is ringing now
    const held = new Map<number, number>();
    for (const src of app.leads.values()) held.set(src.lane, exprToY(src.y) * h);
    for (const b of app.bursts) {
      this.pluck(b.lane, pitchHue(b.midi), 1);
      this.burst(cx(b.lane), exprToY(b.y) * h, pitchHue(b.midi), 14);
    }
    app.bursts.length = 0;
    app.ghosts = app.ghosts.filter((g) => g.t1 > now);
    for (const g of app.ghosts) {
      if (g.t0 > now) continue;
      let lane = ladder.indexOf(g.midi);
      if (lane < 0) lane = ladder.indexOf(g.midi - 12);
      if (lane < 0) continue;
      if (!g.fired) {
        g.fired = true;
        this.pluck(lane, pitchHue(g.midi), 0.85);
        this.burst(cx(lane), h * 0.5, pitchHue(g.midi), 7);
      } else {
        this.amp[lane] = Math.max(this.amp[lane]!, 0.45);
      }
    }
    // Before the first note, and while the tutorial points here, a slow wave
    // strums across so the strings read as something you can play.
    if (!live.get().started || app.coach === "lanes") {
      this.idle += dt * (app.coach === "lanes" ? 9 : 5);
      const lane = Math.floor(this.idle) % (n + 6);
      if (lane < n && this.amp[lane]! < 0.25) this.pluck(lane, pitchHue(ladder[lane]!), app.coach ? 0.5 : 0.9);
    }

    // -------------------------------------------------------------- plexus
    const anchors: { x: number; y: number; hue: number | null }[] = [];
    for (const hand of app.hands) {
      for (const i of [THUMB_TIP, ...FINGER_TIPS]) {
        const p = app.mapVideo(hand.lm[i]!);
        anchors.push({ x: p.x * w, y: p.y * h, hue: null });
      }
    }
    for (const src of app.leads.values()) {
      anchors.push({ x: cx(src.lane), y: exprToY(src.y) * h, hue: pitchHue(src.midi) });
    }
    const drift = motion * (1 + this.energy * 4);
    const base = 0.05 + this.energy * 0.3;
    ctx.lineWidth = 1;
    for (let i = 0; i < this.nodes.length; i++) {
      const a = this.nodes[i]!;
      a.x += a.vx * dt * drift;
      a.y += a.vy * dt * drift;
      if (a.x < -20) a.x = w + 20;
      if (a.x > w + 20) a.x = -20;
      if (a.y < -20) a.y = h + 20;
      if (a.y > h + 20) a.y = -20;
      for (let j = i + 1; j < this.nodes.length; j++) {
        const b = this.nodes[j]!;
        const dx = a.x - b.x;
        const dy = a.y - b.y;
        const d2 = dx * dx + dy * dy;
        if (d2 > LINK * LINK) continue;
        ctx.strokeStyle = `hsla(${accent}, 90%, 72%, ${(1 - Math.sqrt(d2) / LINK) * base})`;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      }
      for (const f of anchors) {
        const d = Math.hypot(a.x - f.x, a.y - f.y);
        const reach = f.hue === null ? 150 : 230;
        if (d > reach) continue;
        const k = 1 - d / reach;
        ctx.strokeStyle = f.hue === null ? `rgba(${INK}, ${k * 0.4})` : `hsla(${f.hue}, 100%, 68%, ${k * 0.75})`;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(f.x, f.y);
        ctx.stroke();
      }
      ctx.fillStyle = `rgba(${INK}, ${0.16 + this.energy * 0.5})`;
      ctx.beginPath();
      ctx.arc(a.x, a.y, a.r * (1 + this.energy), 0, Math.PI * 2);
      ctx.fill();
    }

    // ------------------------------------------------------------- strings
    const hover = app.cursor ? Math.min(n - 1, Math.max(0, Math.floor(app.cursor.x * n))) : -1;
    const hoverIn = app.cursor !== null && app.cursor.x >= 0 && app.cursor.x <= 1;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.lineCap = "round";
    for (let i = 0; i < n; i++) {
      const midi = ladder[i]!;
      const pc = mod12(midi);
      const isRoot = pc === s.keyRoot;
      const inChord = chordPcs.includes(pc);
      const isHeld = held.has(i);
      if (isHeld) this.amp[i] = Math.max(this.amp[i]!, 0.7);
      else this.amp[i] = this.amp[i]! * Math.exp(-dt * 3.2);
      const a = this.amp[i]!;
      const hue = this.hue[i]!;
      const x = cx(i);
      const isHover = hoverIn && hover === i && !isHeld;

      // The lane the hand is over, so you can see what you are about to play.
      if (isHover || isHeld) {
        const g = ctx.createLinearGradient(0, TOP, 0, h);
        const c = isHeld ? `hsla(${hue}, 100%, 64%,` : `rgba(${INK},`;
        g.addColorStop(0, `${c} 0)`);
        g.addColorStop(0.5, `${c} ${isHeld ? 0.2 : 0.06})`);
        g.addColorStop(1, `${c} 0)`);
        ctx.fillStyle = g;
        ctx.fillRect(x - lw / 2, TOP, lw, h - TOP);
      }

      const rest = isRoot ? 0.6 : inChord ? 0.42 : 0.17;
      const width = isRoot ? 2 : inChord ? 1.6 : 1;
      const swing = a * Math.min(lw * 0.42, 15) * motion;
      const phase = this.time * (16 + (i % 5) * 1.7);
      const path = () => {
        ctx.beginPath();
        for (let k = 0; k <= SEGMENTS; k++) {
          const t = k / SEGMENTS;
          const y = TOP + t * (h - TOP);
          const dx = swing * Math.sin(Math.PI * t) * Math.sin(phase) + swing * 0.3 * Math.sin(2 * Math.PI * t) * Math.cos(phase * 1.9);
          if (k === 0) ctx.moveTo(x + dx, y);
          else ctx.lineTo(x + dx, y);
        }
      };
      if (a > 0.03) {
        ctx.strokeStyle = `hsla(${hue}, 100%, 62%, ${a * 0.32})`;
        ctx.lineWidth = 9;
        path();
        ctx.stroke();
      }
      ctx.strokeStyle =
        a > 0.03
          ? `hsla(${hue}, 100%, ${66 + a * 14}%, ${Math.min(1, rest + a)})`
          : inChord
            ? `hsla(${accent}, 85%, 74%, ${rest})`
            : `rgba(${INK}, ${isHover ? 0.5 : rest})`;
      ctx.lineWidth = width + a * 1.6;
      path();
      ctx.stroke();

      const lit = isHeld || a > 0.35;
      ctx.font = `${lit || isRoot ? 600 : 500} ${Math.max(9, Math.min(12, lw * 0.4))}px "IBM Plex Mono", ui-monospace, monospace`;
      ctx.fillStyle = lit
        ? `hsl(${hue}, 100%, 74%)`
        : `rgba(${INK}, ${isRoot ? 1 : inChord ? 0.8 : isHover ? 0.8 : 0.4})`;
      ctx.fillText(noteName(midi), x, 24);
      ctx.fillStyle = lit ? `hsl(${hue}, 100%, 70%)` : `rgba(${INK}, ${isRoot ? 0.9 : 0.3})`;
      ctx.beginPath();
      ctx.arc(x, TOP, isRoot ? 3 : 2, 0, Math.PI * 2);
      ctx.fill();
    }

    // --------------------------------------------------------------- sparks
    this.sparks = this.sparks.filter((p) => p.life > 0);
    for (const p of this.sparks) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 1 - dt * 2.4;
      p.vy *= 1 - dt * 2.4;
      p.life -= dt * 1.6;
      ctx.fillStyle = `hsla(${p.hue}, 100%, 70%, ${Math.max(0, p.life)})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 0.8 + p.life * 2.4, 0, Math.PI * 2);
      ctx.fill();
    }

    // ------------------------------------------------- cursor + held notes
    if (app.cursor && hoverIn && !held.size) {
      const y = exprToY(app.cursor.y) * h;
      ctx.strokeStyle = `rgba(${INK}, 0.75)`;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(cx(hover), y, 11, 0, Math.PI * 2);
      ctx.stroke();
    }
    for (const src of app.leads.values()) {
      const x = cx(src.lane);
      const y = exprToY(src.y) * h;
      const hue = pitchHue(src.midi);
      ctx.fillStyle = `hsl(${hue}, 100%, 64%)`;
      ctx.beginPath();
      ctx.arc(x, y, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = `hsla(${hue}, 100%, 70%, 0.5)`;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(x, y, 18 + Math.sin(this.time * 9) * 2 * motion, 0, Math.PI * 2);
      ctx.stroke();
      ctx.font = `700 20px "Unbounded Variable", system-ui, sans-serif`;
      ctx.fillStyle = `rgb(${INK})`;
      ctx.fillText(noteName(src.midi, true), x, y - 40);
    }

    // ---------------------------------------------------------------- hands
    const leadSide = s.swapHands ? "left" : "right";
    for (const hand of app.hands) {
      const pts = hand.lm.map((p) => {
        const q = app.mapVideo(p);
        return { x: q.x * w, y: q.y * h };
      });
      const isLead = hand.side === leadSide;
      ctx.lineWidth = 6;
      ctx.strokeStyle = "rgba(5, 5, 6, 0.5)";
      this.bones(ctx, pts);
      ctx.lineWidth = 1.8;
      ctx.strokeStyle = `rgba(${INK}, 0.92)`;
      this.bones(ctx, pts);
      for (let i = 0; i < pts.length; i++) {
        const p = pts[i]!;
        const tip = i === THUMB_TIP || (FINGER_TIPS as readonly number[]).includes(i);
        ctx.fillStyle = `rgb(${INK})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, tip ? 4 : 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
      if (hand.touch >= 0) {
        const tip = pts[FINGER_TIPS[hand.touch]!]!;
        const thumb = pts[THUMB_TIP]!;
        ctx.fillStyle = `hsl(${isLead ? 68 : accent}, 100%, 64%)`;
        ctx.beginPath();
        ctx.arc((tip.x + thumb.x) / 2, (tip.y + thumb.y) / 2, 8, 0, Math.PI * 2);
        ctx.fill();
      }
      const wrist = pts[0]!;
      ctx.font = `500 10px "IBM Plex Mono", ui-monospace, monospace`;
      ctx.fillStyle = `rgba(${INK}, 0.75)`;
      ctx.fillText(isLead ? "MELODY" : "CHORDS", wrist.x, wrist.y + 24);
    }

    // ------------------------------------------ chord hand's filter position
    if (app.padOpen !== null) {
      const x = (lay.chords[0] < lay.lanes[0] ? lay.chords[1] : lay.chords[0]) * w + (lay.chords[0] < lay.lanes[0] ? 14 : -14);
      const top = lay.chordY[0] * h;
      const len = (lay.chordY[1] - lay.chordY[0]) * h - 10;
      ctx.fillStyle = `rgba(${INK}, 0.14)`;
      ctx.fillRect(x - 1.5, top, 3, len);
      ctx.fillStyle = `hsl(${accent}, 100%, 66%)`;
      ctx.fillRect(x - 1.5, top + (1 - app.padOpen) * len, 3, app.padOpen * len);
      ctx.beginPath();
      ctx.arc(x, top + (1 - app.padOpen) * len, 5, 0, Math.PI * 2);
      ctx.fill();
    }

    // ---------------------------------------------------------------- scope
    const wave = app.engine.waveform();
    ctx.strokeStyle = `hsla(${accent}, 100%, 68%, ${0.2 + this.energy * 0.7})`;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    const mid = h - 26;
    for (let i = 0; i < 256; i++) {
      const y = mid + wave[i * 4]! * 40;
      if (i === 0) ctx.moveTo(0, y);
      else ctx.lineTo((i * w) / 255, y);
    }
    ctx.stroke();
  }

  private pluck(lane: number, hue: number, strength: number): void {
    if (lane < 0 || lane >= this.amp.length) return;
    this.amp[lane] = Math.max(this.amp[lane]!, strength);
    this.hue[lane] = hue;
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
      const v = 60 + Math.random() * 240;
      this.sparks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0.6 + Math.random() * 0.5, hue });
    }
    if (this.sparks.length > 400) this.sparks.splice(0, this.sparks.length - 400);
  }
}
