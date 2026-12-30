import { GAP, type Control, type MotionSample } from './control.ts';
import { cross, keepInRoom, length, mix, normalize, type Vec } from './vector.ts';

/**
 * Time in s after which the accelerometer has corrected the gyroscope. Short
 * enough to cancel gyroscope drift, long enough to ignore the jerks of a hand.
 */
const CORRECTION = 2;
/** The same without a gyroscope, where the accelerometer has to do it all. */
const CORRECTION_ALONE = 0.12;
/** If the force differs from gravity by this many m/s², it counts half. */
const JERK = 1;
const GRAVITY = 9.81;

/**
 * Steers by tilting the phone to the left or right.
 *
 * The angle is the one between the screen's horizontal axis and the horizon. It
 * is known in every pose, flat, upright or in between, and gravity keeps it from
 * drifting. The gyroscope delivers the fast part, because the accelerometer
 * cannot tell a tilt from a sideways push.
 */
export class Tilt implements Control {
  /** Angle in rad between the middle and the edge of the court. */
  reach: number;
  at = 0;
  position = 0.5;
  velocity = 0;
  private up: Vec | null = null;
  private lastRate: Vec = [0, 0, 0];
  private angle = 0;
  private middle = 0;

  constructor(reach: number) {
    this.reach = reach;
  }

  push({ at, dt, force, rate }: MotionSample): void {
    this.at = at;
    const measured = normalize(force);
    if (!this.up || dt > GAP) {
      this.up = measured;
    } else {
      if (rate) this.up = keepInRoom(this.up, mix(this.lastRate, rate, 0.5), dt);
      // A hand that pushes changes the force, and then it does not point straight up.
      const trust = 1 / (1 + ((length(force) - GRAVITY) / JERK) ** 2);
      const share = rate ? trust * (1 - Math.exp(-dt / CORRECTION)) : 1 - Math.exp(-dt / CORRECTION_ALONE);
      this.up = normalize(mix(this.up, measured, share));
    }
    const before = this.angle;
    // Right side down means that the right-hand axis points away from "up".
    this.angle = -Math.asin(Math.max(-1, Math.min(1, this.up[0])));
    const speed = rate
      ? -cross(this.up, rate)[0] / Math.max(0.2, Math.cos(this.angle))
      : (this.angle - before) / Math.max(dt, 1e-3);
    if (rate) this.lastRate = rate;
    this.velocity = speed / (2 * this.reach);
    this.position = 0.5 + (this.angle - this.middle) / (2 * this.reach);
  }

  centre(): void {
    this.middle = this.angle;
    this.position = 0.5;
  }
}
