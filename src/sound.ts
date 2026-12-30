import type { GameEvent } from './game.ts';

/** Pitch in Hz and length in ms, close to the tones of the 1972 arcade cabinet. */
const TONES: Record<GameEvent, [number, number]> = {
  paddle: [459, 96],
  wall: [226, 16],
  score: [490, 257],
  over: [490, 700],
};

export class Sound {
  enabled = true;
  private context: AudioContext | null = null;

  /** Browsers allow sound only after a click or key press, so call this from one. */
  unlock(): void {
    this.context ??= new AudioContext({ latencyHint: 'interactive' });
    void this.context.resume();
  }

  play(event: GameEvent): void {
    const c = this.context;
    if (!this.enabled || !c || c.state !== 'running') return;
    const [frequency, ms] = TONES[event];
    const end = c.currentTime + ms / 1000;
    const gain = c.createGain();
    gain.gain.setValueAtTime(0.06, c.currentTime);
    gain.gain.setValueAtTime(0.06, end - 0.004);
    gain.gain.linearRampToValueAtTime(0, end);
    const tone = c.createOscillator();
    tone.type = 'square';
    tone.frequency.value = frequency;
    tone.connect(gain).connect(c.destination);
    tone.start();
    tone.stop(end);
  }
}
