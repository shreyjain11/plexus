# Plexus

**Play music with your hands.** Plexus is an instrument made of air: a webcam tracks both hands, one plays melody, the other holds chords, and a drum machine, bass line and looper run underneath. Everything is synthesized live in the browser — no samples, no backend, and the camera feed never leaves the device.

**Live:** [plexus.jainshrey.com](https://plexus.jainshrey.com)

## How to play

| | |
| --- | --- |
| **Melody hand** (right) | Move sideways to pick a lane, touch **thumb → index** to play it. Raise the hand to brighten the tone and bring in vibrato. |
| | **thumb → middle** adds a diatonic harmony · **ring** glides between notes · **pinky** plays an octave up |
| **Chord hand** (left) | **thumb → index / middle / ring / pinky** holds chords 1–4. Raise the hand to open the filter, tilt the wrist for more reverb. |
| **No camera** | Press and drag across the strings, hold the chord pads (multi-touch works). Keys: `A`–`'` melody, `1`–`4` chords, `Shift` harmony. |
| **Transport** | `Space` beat · `R` loop · `Backspace` undo layer · `Z`/`X` octave · `T` tap tempo · `?` help |

Every lane is in key, so there are no wrong notes. Lanes that belong to the sounding chord are tinted; the root is underlined.

## What's in it

- **A tutorial that watches you play** — first visit walks through camera, first note, melody, chords, beat and looping; each step completes the moment you actually do it. Replay it from `?`.
- **Strings of light** — every note of the scale is a string that rings when played and brightens when it belongs to the sounding chord.
- **Six melody sounds, four chord sounds** — FM, subtractive and additive voices built from oscillators, with a shared tempo-locked echo and a generated-impulse reverb.
- **Eight grooves** with an editable 6-voice × 16-step grid, swing, and a bass line that follows the chord root. The kick ducks the pad.
- **A bar-locked looper** that records what you *played*, not audio — so loops follow tempo, sound and key changes. Overdub in layers, undo one at a time.
- **Eight chord progressions**, per-slot chord editing, ten scales, auto-advance, an arpeggiator, and three lane modes (in key / chord tones / chromatic).
- **Autoplay** — a chord-aware generative soloist, for when you just want to listen.
- **Record a take** to an audio file, **share a setup** as a link, and **MIDI out** (melody ch. 1, chords ch. 2, drums ch. 10) to drive a DAW or hardware.
- **The plexus** — a drifting node network that ties itself to your fingertips and takes its colour from the chord that's sounding.

## Develop

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # theory, looper and gesture unit tests
npm run build      # type-check + static bundle in dist/
```

Stack: Vite, React 19, TypeScript, Web Audio, `@mediapipe/tasks-vision` (hand landmarks, loaded from a CDN at runtime).

```
src/
  audio/     engine (voices, drums, FX), transport, looper, grooves
  gesture/   camera + MediaPipe tracker, pure pose analysis, One-Euro smoothing
  music/     scales, chords, voicing, the melody ladder
  core/      the performance controller, settings store, MIDI out
  ui/        stage canvas, control panel, styles
```

`window.__plexus` exposes the controller for debugging; hand tracking can be exercised without a camera by calling `__plexus.tracker.onHands([...])`.

## Notes

- Hand tracking needs a secure context (HTTPS or localhost) and works best in Chrome, Edge or Safari with decent light.
- If melody and chords come up on the wrong hands, flip **Setup → Swap hands**.
