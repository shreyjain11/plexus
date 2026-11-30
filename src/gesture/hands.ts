/** Pure hand-pose analysis: 21 landmarks in, musical gestures out. */

export interface Pt {
  x: number;
  y: number;
}

export const WRIST = 0;
export const THUMB_TIP = 4;
export const MIDDLE_MCP = 9;
export const FINGER_TIPS = [8, 12, 16, 20] as const;

/** Thumb-to-fingertip distance, as a fraction of palm length. */
export const TOUCH_ON = 0.36;
export const TOUCH_OFF = 0.52;

export const HAND_BONES: ReadonlyArray<readonly [number, number]> = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [0, 17], [17, 18], [18, 19], [19, 20],
];

export interface HandPose {
  /** Which finger the thumb is touching: 0 index … 3 pinky, −1 none. */
  touch: number;
  ratios: number[];
  /** Wrist roll in radians: 0 = fingers straight up, positive = clockwise. */
  roll: number;
  /** Where the touch is happening (thumb ↔ finger midpoint). */
  pinch: Pt;
  /** Palm centre. */
  center: Pt;
}

const dist = (a: Pt, b: Pt): number => Math.hypot(a.x - b.x, a.y - b.y);

/**
 * `lm` must be in an isotropic space (x already multiplied by the frame's
 * aspect ratio) or distances skew on wide video.
 *
 * Touch is winner-takes-all with hysteresis: curling the middle finger to the
 * thumb drags the index along with it, so only the closest finger may win, and
 * once one has, it holds until it clearly lets go. A held note never flickers.
 */
export function analyzeHand(lm: Pt[], prevTouch: number): HandPose {
  const wrist = lm[WRIST]!;
  const mcp = lm[MIDDLE_MCP]!;
  const thumb = lm[THUMB_TIP]!;
  const scale = Math.max(dist(wrist, mcp), 1e-5);
  const ratios = FINGER_TIPS.map((i) => dist(thumb, lm[i]!) / scale);

  let touch = -1;
  if (prevTouch >= 0 && ratios[prevTouch]! < TOUCH_OFF) {
    touch = prevTouch;
  } else {
    let best = TOUCH_ON;
    ratios.forEach((r, i) => {
      if (r < best) {
        best = r;
        touch = i;
      }
    });
  }

  const tip = lm[FINGER_TIPS[touch >= 0 ? touch : 0]!]!;
  return {
    touch,
    ratios,
    roll: Math.atan2(mcp.x - wrist.x, wrist.y - mcp.y),
    pinch: { x: (thumb.x + tip.x) / 2, y: (thumb.y + tip.y) / 2 },
    center: { x: (wrist.x + mcp.x) / 2, y: (wrist.y + mcp.y) / 2 },
  };
}

/** Map a value through a centred deadzone to −1…1. */
export function deadzone(v: number, dead: number, full: number): number {
  const a = Math.abs(v);
  if (a <= dead) return 0;
  return Math.sign(v) * Math.min(1, (a - dead) / (full - dead));
}
