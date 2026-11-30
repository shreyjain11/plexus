import { FilesetResolver, HandLandmarker } from "@mediapipe/tasks-vision";
import { analyzeHand, type Pt } from "./hands";
import { OneEuroPoint } from "./oneEuro";

const WASM_URL = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.35/wasm";
const MODEL_URL =
  "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task";

export type Side = "left" | "right";
export type CameraStatus = "off" | "loading" | "on" | "denied" | "error";

export interface TrackedHand {
  /** The player's own hand, not the camera's. */
  side: Side;
  /** Landmarks, mirrored, normalized to the video frame (0…1). */
  lm: Pt[];
  touch: number;
  roll: number;
  /** Smoothed touch point, mirrored + normalized. */
  pinch: Pt;
  center: Pt;
}

class Slot {
  filter = new OneEuroPoint({ minCutoff: 1.4, beta: 0.02, dCutoff: 1 });
  touch = -1;
  seen = false;
}

/**
 * Camera + MediaPipe hand landmarks. The video never leaves the device: the
 * model runs in WebAssembly/WebGL in this tab.
 */
export class HandTracker {
  status: CameraStatus = "off";
  message = "";
  onStatus: (s: CameraStatus, msg: string) => void = () => {};
  onHands: (hands: TrackedHand[]) => void = () => {};

  private video: HTMLVideoElement | null = null;
  private stream: MediaStream | null = null;
  private landmarker: HandLandmarker | null = null;
  private raf: number | null = null;
  private timer: number | null = null;
  private session = 0;
  private lastTime = -1;
  private slots: Record<Side, Slot> = { left: new Slot(), right: new Slot() };

  private set(status: CameraStatus, message = ""): void {
    this.status = status;
    this.message = message;
    this.onStatus(status, message);
  }

  async enable(video: HTMLVideoElement): Promise<void> {
    if (this.status === "loading" || this.status === "on") return;
    if (!navigator.mediaDevices?.getUserMedia) {
      this.set("error", "This browser has no camera access.");
      return;
    }
    this.set("loading");
    const session = ++this.session;
    this.video = video;

    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "user", width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 60 } },
        audio: false,
      });
    } catch (err) {
      const name = err instanceof DOMException ? err.name : "";
      if (name === "NotAllowedError" || name === "SecurityError") {
        this.set("denied", "Camera blocked. Allow it in the address bar, or play with mouse, touch and keys.");
      } else if (name === "NotFoundError" || name === "OverconstrainedError") {
        this.set("error", "No camera found. Mouse, touch and keys still play.");
      } else {
        this.set("error", "Couldn't start the camera. Mouse, touch and keys still play.");
      }
      return;
    }
    if (session !== this.session) {
      stream.getTracks().forEach((t) => t.stop());
      return;
    }
    this.stream = stream;
    video.srcObject = stream;
    try {
      await video.play();
    } catch {
      /* muted + playsInline video plays regardless */
    }

    try {
      const vision = await FilesetResolver.forVisionTasks(WASM_URL);
      const make = (delegate: "GPU" | "CPU") =>
        HandLandmarker.createFromOptions(vision, {
          baseOptions: { modelAssetPath: MODEL_URL, delegate },
          runningMode: "VIDEO",
          numHands: 2,
          minHandDetectionConfidence: 0.55,
          minTrackingConfidence: 0.55,
          minHandPresenceConfidence: 0.55,
        });
      let lm: HandLandmarker;
      try {
        lm = await make("GPU");
      } catch {
        lm = await make("CPU");
      }
      if (session !== this.session) {
        lm.close();
        return;
      }
      this.landmarker = lm;
    } catch {
      if (session === this.session) {
        this.teardown();
        this.set("error", "Couldn't load the hand model — check your connection and try again.");
      }
      return;
    }

    this.set("on");
    const loop = () => {
      if (session !== this.session) return;
      this.frame();
      this.raf = requestAnimationFrame(loop);
    };
    this.raf = requestAnimationFrame(loop);
    // rAF pauses in background tabs; keep hands alive (slowly) so held notes release.
    this.timer = window.setInterval(() => {
      if (document.hidden) this.frame();
    }, 200);
  }

  disable(): void {
    this.session++;
    this.teardown();
    this.onHands([]);
    this.set("off");
  }

  private teardown(): void {
    if (this.raf !== null) cancelAnimationFrame(this.raf);
    if (this.timer !== null) clearInterval(this.timer);
    this.raf = null;
    this.timer = null;
    this.stream?.getTracks().forEach((t) => t.stop());
    this.stream = null;
    if (this.video) this.video.srcObject = null;
    this.landmarker?.close();
    this.landmarker = null;
    this.lastTime = -1;
  }

  private frame(): void {
    const video = this.video;
    const lm = this.landmarker;
    if (!video || !lm || video.readyState < 2 || video.currentTime === this.lastTime) return;
    this.lastTime = video.currentTime;
    const now = performance.now();
    let result;
    try {
      result = lm.detectForVideo(video, now);
    } catch {
      return;
    }
    const aspect = video.videoWidth / Math.max(1, video.videoHeight);
    const hands: TrackedHand[] = [];
    const used: Record<Side, boolean> = { left: false, right: false };

    for (let i = 0; i < (result.landmarks?.length ?? 0); i++) {
      const raw = result.landmarks[i];
      const label = result.handedness?.[i]?.[0];
      if (!raw || !label || label.score < 0.6) continue;
      // MediaPipe names hands as if the frame were already mirrored; a raw
      // webcam frame is not, so its "Left" is the player's right hand.
      let side: Side = label.categoryName === "Left" ? "right" : "left";
      if (used[side]) side = side === "left" ? "right" : "left";
      if (used[side]) continue;
      used[side] = true;

      const slot = this.slots[side];
      slot.seen = true;
      const mirrored = raw.map((p) => ({ x: 1 - p.x, y: p.y }));
      const pose = analyzeHand(
        mirrored.map((p) => ({ x: p.x * aspect, y: p.y })),
        slot.touch,
      );
      slot.touch = pose.touch;
      const pinch = slot.filter.filter(pose.pinch.x / aspect, pose.pinch.y, now);
      hands.push({
        side,
        lm: mirrored,
        touch: pose.touch,
        roll: pose.roll,
        pinch,
        center: { x: pose.center.x / aspect, y: pose.center.y },
      });
    }
    for (const side of ["left", "right"] as const) {
      const slot = this.slots[side];
      if (!used[side] && slot.seen) {
        slot.seen = false;
        slot.touch = -1;
        slot.filter.reset();
      }
    }
    this.onHands(hands);
  }
}
