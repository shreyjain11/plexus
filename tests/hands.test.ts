import { describe, expect, it } from "vitest";
import { TOUCH_OFF, TOUCH_ON, analyzeHand, deadzone, type Pt } from "../src/gesture/hands";

/** An upright open hand: wrist at the bottom, palm length 1. */
function hand(overrides: Record<number, Pt> = {}): Pt[] {
  const lm: Pt[] = Array.from({ length: 21 }, () => ({ x: 0, y: 0 }));
  lm[0] = { x: 0, y: 1 };
  lm[9] = { x: 0, y: 0 };
  lm[4] = { x: -0.9, y: 0.2 };
  lm[8] = { x: -0.3, y: -0.9 };
  lm[12] = { x: 0, y: -1 };
  lm[16] = { x: 0.3, y: -0.9 };
  lm[20] = { x: 0.6, y: -0.6 };
  for (const [i, p] of Object.entries(overrides)) lm[Number(i)] = p;
  return lm;
}

describe("analyzeHand", () => {
  it("reports no touch on an open hand", () => {
    expect(analyzeHand(hand(), -1).touch).toBe(-1);
  });

  it("detects which finger meets the thumb", () => {
    const thumb = { x: -0.2, y: -0.3 };
    expect(analyzeHand(hand({ 4: thumb, 8: { x: -0.25, y: -0.35 } }), -1).touch).toBe(0);
    expect(analyzeHand(hand({ 4: thumb, 16: { x: -0.15, y: -0.3 } }), -1).touch).toBe(2);
  });

  it("lets only the closest finger win", () => {
    const pose = analyzeHand(hand({ 4: { x: 0, y: -0.3 }, 8: { x: -0.2, y: -0.4 }, 12: { x: 0.02, y: -0.33 } }), -1);
    expect(pose.touch).toBe(1);
  });

  it("holds a touch through the hysteresis band", () => {
    const mid = (TOUCH_ON + TOUCH_OFF) / 2;
    const lm = hand({ 4: { x: 0, y: 0 }, 8: { x: mid, y: 0 } });
    expect(analyzeHand(lm, -1).touch).toBe(-1);
    expect(analyzeHand(lm, 0).touch).toBe(0);
  });

  it("measures wrist roll from vertical", () => {
    expect(analyzeHand(hand(), -1).roll).toBeCloseTo(0);
    expect(analyzeHand(hand({ 9: { x: 1, y: 1 } }), -1).roll).toBeCloseTo(Math.PI / 2);
  });
});

describe("deadzone", () => {
  it("is flat in the middle and saturates at the rails", () => {
    expect(deadzone(0.1, 0.2, 1)).toBe(0);
    expect(deadzone(0.6, 0.2, 1)).toBeCloseTo(0.5);
    expect(deadzone(-3, 0.2, 1)).toBe(-1);
  });
});
