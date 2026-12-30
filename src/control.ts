import type { Vec } from './vector.ts';

/** After a gap of this many s, for example in the background, the pose is measured afresh. */
export const GAP = 0.25;

/** One reading of the motion sensors, in screen axes: x right, y up, z towards the player. */
export interface MotionSample {
  /** Time in ms, on the clock of `performance.now()`. */
  at: number;
  /** Seconds since the previous sample, Infinity for the first one. */
  dt: number;
  /** What the accelerometer feels in m/s². At rest that is 9.81 straight up. */
  force: Vec;
  /** Rotation in rad/s, or null if the phone has no gyroscope. */
  rate: Vec | null;
}

/** Where the phone is, as the camera sees it. The room's y axis points up. */
export interface Pose {
  /** Time in ms at which the browser delivered it. The picture is older. */
  at: number;
  /** Place of the lens in the room in m. */
  lens: Vec;
  /** Where the screen's x, y and z axes point in the room. */
  axes: readonly [Vec, Vec, Vec];
}

/** Turns motion into a paddle position from 0 (left) to 1 (right). */
export interface Control {
  /** Time in ms for which position and velocity hold. */
  readonly at: number;
  /** Not clamped, and as fresh as the last sample. */
  readonly position: number;
  /** Units of `position` per second. */
  readonly velocity: number;
  push(sample: MotionSample): void;
  /** Makes the present pose the middle of the court. */
  centre(): void;
}
