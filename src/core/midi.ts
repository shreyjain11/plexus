/** Optional Web MIDI output so Plexus can drive a DAW or hardware synth. */
export class MidiOut {
  private out: MIDIOutput | null = null;
  name = "";

  get active(): boolean {
    return this.out !== null;
  }

  async enable(): Promise<boolean> {
    if (!("requestMIDIAccess" in navigator)) return false;
    try {
      const access = await navigator.requestMIDIAccess();
      const first = Array.from(access.outputs.values())[0];
      if (!first) return false;
      this.out = first;
      this.name = first.name ?? "MIDI device";
      return true;
    } catch {
      return false;
    }
  }

  disable(): void {
    this.out = null;
  }

  /** `at` is a performance.now() timestamp; omit for "immediately". */
  on(channel: number, note: number, vel = 100, at?: number): void {
    this.out?.send([0x90 | channel, note & 127, vel & 127], at);
  }

  off(channel: number, note: number, at?: number): void {
    this.out?.send([0x80 | channel, note & 127, 0], at);
  }
}
