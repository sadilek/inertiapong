import { add, length, scale, type Vec } from './vector.ts';

// From a random search over scripts/simulate.ts. Many neighbouring values did about
// equally well, these lie in the middle of them.

/** Length in s of the window that has to be quiet. */
const WINDOW = 0.08;
/** Quiet means at most this many times the usual unrest at rest. */
const FACTOR = 2;
/** Lower and upper limit for the spread of the acceleration in m/s². */
const FORCE = [0.2, 1] as const;
/** Lower and upper limit for the rotation in rad/s. */
const RATE = [0.07, 0.4] as const;
/** Number of samples from which the usual unrest is taken, about 5 s. */
const MEMORY = 300;

/** The calmest fifth of the last seconds, times a factor, within limits. */
class Limit {
  value: number;
  private readonly lo: number;
  private readonly hi: number;
  private readonly past: number[] = [];
  private count = 0;

  constructor([lo, hi]: readonly [number, number]) {
    this.lo = lo;
    this.hi = hi;
    this.value = (lo + hi) / 3;
  }

  learn(unrest: number): void {
    this.past[this.count++ % MEMORY] = unrest;
    if (this.count < 30 || this.count % 10) return;
    const usual = [...this.past].sort((a, b) => a - b)[Math.floor(this.past.length / 5)];
    this.value = Math.min(this.hi, Math.max(this.lo, FACTOR * usual));
  }
}

/**
 * Recognises that the phone rests, on a table as well as in a trembling hand.
 * Hands tremble very differently, so the limits adapt to what the last seconds
 * showed. With fixed ones, a shaky hand would never count as resting.
 */
export class RestDetector {
  private readonly force = new Limit(FORCE);
  private readonly rate = new Limit(RATE);
  private window: { dt: number; force: Vec; rate: number }[] = [];

  /** @returns true while the phone rests */
  push(dt: number, force: Vec, rate: Vec): boolean {
    this.window.push({ dt, force, rate: length(rate) });
    let span = this.window.reduce((sum, s) => sum + s.dt, 0);
    while (span - this.window[0].dt >= WINDOW) span -= this.window.shift()!.dt;

    const mean = scale(this.window.reduce<Vec>((sum, s) => add(sum, s.force), [0, 0, 0]), 1 / this.window.length);
    const spread = Math.max(...this.window.map((s) => length(add(s.force, mean, -1))));
    const fastest = Math.max(...this.window.map((s) => s.rate));
    this.force.learn(spread);
    this.rate.learn(fastest);
    return span >= WINDOW && spread < this.force.value && fastest < this.rate.value;
  }
}
