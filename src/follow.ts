import type { Control } from './control.ts';

/** Delay in ms that lies outside our view: event delivery and the display. */
export const DELAY = 25;
/** The paddle moves on for at most this long in ms when no new sample arrives. */
const MAX_SINCE = 50;
/** Speed in court widths per second at which half of the look-ahead is applied. */
const QUIET_SPEED = 0.4;
/** Time constant in s with which the paddle glides to its target. */
const EASE = 0.01;
/** The paddle stays while its target is within this distance. */
const DEAD_BAND = 0.005;

/**
 * Turns the latest measurement into the paddle position to draw now. It looks
 * ahead along the measured speed to hide the delay, but not while the hand only
 * trembles, and it glides instead of jumping from sample to sample.
 */
export class Follower {
  delay = DELAY;
  private eased = NaN;
  private shown = NaN;
  private shownAt = 0;

  /** @param now in ms. @returns 0 (left) to 1 (right) */
  show({ at, position, velocity }: Pick<Control, 'at' | 'position' | 'velocity'>, now: number): number {
    const since = Math.min(MAX_SINCE, Math.max(0, now - at));
    const moving = velocity ** 2 / (velocity ** 2 + QUIET_SPEED ** 2);
    const ahead = (since + this.delay) / 1000 + EASE;
    const target = Math.min(1, Math.max(0, position + velocity * ahead * moving));
    if (Number.isNaN(this.eased)) {
      this.eased = this.shown = target;
    } else {
      const dt = Math.max(0, now - this.shownAt) / 1000;
      this.eased += (1 - Math.exp(-dt / EASE)) * (target - this.eased);
      this.shown = Math.min(this.eased + DEAD_BAND, Math.max(this.eased - DEAD_BAND, this.shown));
    }
    this.shownAt = now;
    return this.shown;
  }
}
