import { SampleClock } from './clock.ts';
import type { MotionSample } from './control.ts';
import { dot, scale, type Vec } from './vector.ts';

const DEG = Math.PI / 180;
/** Phones without a sensor stay silent, so after this many ms the search ends. */
const PATIENCE = 2000;
/** Events to wait for `deviceorientation`, which tells which way the force points. */
const SIGN_WAIT = 30;

export type MotionProblem = 'insecure' | 'missing' | 'denied';

type WithPermission = { requestPermission?: () => Promise<PermissionState> };

/** "Up" in phone axes, from the angles of a `deviceorientation` event in degrees. */
export function upFromAngles(beta: number, gamma: number): Vec {
  const b = beta * DEG;
  const g = gamma * DEG;
  return [-Math.cos(b) * Math.sin(g), Math.sin(b), Math.cos(b) * Math.cos(g)];
}

/** From phone axes to screen axes. The angle is the one of `screen.orientation`. */
export function toScreen([x, y, z]: Vec, angle: number): Vec {
  const cos = Math.round(Math.cos(angle * DEG));
  const sin = Math.round(Math.sin(angle * DEG));
  return [x * cos - y * sin, x * sin + y * cos, z];
}

/**
 * Reads the motion sensors through `devicemotion`.
 *
 * Browsers agree on the axes and on the angles of `deviceorientation`, but iOS
 * reports the acceleration the wrong way round. Comparing it once with the angles
 * settles the sign on any phone, without asking which browser this is.
 */
export class MotionSource {
  onSample: (sample: MotionSample) => void = () => {};
  readonly clock = new SampleClock();
  private sign = 0;
  private up: Vec | null = null;
  private events = 0;
  private started = false;

  /** Whether samples arrive. */
  get ready(): boolean {
    return this.sign !== 0;
  }

  /**
   * Call it from a click, iOS asks the player for permission then. Without a click,
   * it works only where nobody has to be asked.
   * @returns what is in the way, or null once samples arrive
   */
  async start(): Promise<MotionProblem | null> {
    if (!window.isSecureContext) return 'insecure';
    if (typeof DeviceMotionEvent === 'undefined') return 'missing';
    try {
      // Both requests have to go out within the click, so no await in between.
      const answers = await Promise.all(
        [DeviceMotionEvent, DeviceOrientationEvent].map((type) => (type as WithPermission).requestPermission?.() ?? 'granted'),
      );
      if (answers.includes('denied')) return 'denied';
    } catch {
      return 'denied';
    }
    if (!this.started) {
      this.started = true;
      window.addEventListener('deviceorientation', (e) => {
        if (e.beta !== null && e.gamma !== null) this.up = upFromAngles(e.beta, e.gamma);
      });
      window.addEventListener('devicemotion', (e) => this.read(e));
    }
    const deadline = performance.now() + PATIENCE;
    while (!this.ready && performance.now() < deadline) await new Promise((resolve) => setTimeout(resolve, 30));
    return this.ready ? null : 'missing';
  }

  private read(e: DeviceMotionEvent): void {
    const a = e.accelerationIncludingGravity;
    if (a?.x == null || a.y == null || a.z == null) return;
    const force: Vec = [a.x, a.y, a.z];
    if (!this.sign && !this.findSign(force)) return;

    const r = e.rotationRate;
    const rate: Vec | null = r?.alpha == null || r.beta == null || r.gamma == null ? null : [r.alpha, r.beta, r.gamma];
    const angle = screen.orientation?.angle ?? 0;
    this.onSample({
      ...this.clock.tick(performance.now()),
      force: toScreen(scale(force, this.sign), angle),
      rate: rate && toScreen(scale(rate, DEG), angle),
    });
  }

  private findSign(force: Vec): boolean {
    this.events++;
    const along = this.up ? dot(force, this.up) : 0;
    if (Math.abs(along) > 5) this.sign = Math.sign(along);
    else if (this.events > SIGN_WAIT) this.sign = 'requestPermission' in DeviceMotionEvent ? -1 : 1;
    return this.sign !== 0;
  }
}
