/** How fast the estimated times follow the arrivals. */
const FOLLOW = 0.1;
/** Beyond this many ms the arrivals win at once, after a pause for example. */
const MAX_OFF = 60;

/**
 * Sensors measure at an even pace, but events arrive a few ms early or late.
 * Integrating over the uneven gaps would add errors, so this evens them out.
 */
export class SampleClock {
  /** Smoothed time between samples in ms. */
  interval: number;
  private at = -Infinity;
  private arrived = -Infinity;

  constructor(interval = 1000 / 60) {
    this.interval = interval;
  }

  /** @returns the time of the sample in ms, and the seconds since the previous one */
  tick(arrived: number): { at: number; dt: number } {
    const gap = arrived - this.arrived;
    this.arrived = arrived;
    const off = arrived - (this.at + this.interval);
    if (Math.abs(off) > MAX_OFF) {
      this.at = arrived;
      return { at: arrived, dt: Math.max(0, gap) / 1000 };
    }
    if (gap < 100) this.interval += 0.02 * (gap - this.interval);
    const step = Math.max(1, this.interval + FOLLOW * off);
    this.at += step;
    return { at: this.at, dt: step / 1000 };
  }
}
