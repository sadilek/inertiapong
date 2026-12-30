import { GAP, type Control, type MotionSample } from './control.ts';
import { RestDetector } from './rest.ts';
import { add, dot, keepInRoom, length, mix, normalize, type Vec } from './vector.ts';

/** Over how many seconds of rest gravity is averaged at most. */
const REST_AVERAGE = 0.4;
/** A stroke of the hand is over after this many s. What goes on longer is mostly error. */
const LONG = 0.9;
/** Time constant in s with which the speed fades then. */
const FADE = 0.4;
/** Time constant in s with which gravity is corrected then. */
const CORRECTION = 1;

/**
 * How far below the motion sensor the player's paddle is drawn, in m. Phones do not
 * tell, but the sensor usually sits in the upper half. When the phone turns, its
 * lower end moves although the sensor does not.
 */
const ARM = 0.1;

/**
 * The paddle goes along with the phone, measured by the motion sensors alone. The
 * game uses it only to bridge moments in which the camera sees nothing.
 *
 * Integrating acceleration twice drifts away within seconds: a tilt error of one
 * degree looks like 0.17 m/s², and that is 8 cm after one second. A stroke of the
 * hand takes only a third of a second, though, and between strokes the phone
 * rests. A rest provides three facts at once: the speed is zero, what the
 * accelerometer shows is nothing but gravity, and any speed left over was an
 * error. Such an error grows evenly during the stroke, so the position is off by
 * half of it times the duration, which gets subtracted.
 *
 * What remains is a small error per stroke, and slow movements get lost, because
 * they look like rest. See room.ts for the control that does not have this problem.
 * At the edge the paddle stops, and it comes back as soon as the phone does.
 */
export class Slide implements Control {
  /** Way of the paddle in m from one edge of the court to the other. */
  range: number;
  at = 0;
  velocity = 0;
  /** Way of the phone to the right in m since the paddle was in the middle, limited to the court. */
  private place = 0;
  /** In m/s. */
  private speed = 0;
  private lastPush = 0;
  private lastRate: Vec = [0, 0, 0];
  /** What the accelerometer would show if the phone rested in its present pose. */
  private gravity: Vec | null = null;
  /** Horizontal direction to the player's right. Both vectors are fixed in the room. */
  private right: Vec = [1, 0, 0];
  private rest = new RestDetector();
  private resting = 0;
  private sinceRest = 0;
  /** How far the phone went on beyond the edge since the last rest, in m. */
  private beyond = 0;

  constructor(range: number) {
    this.range = range;
  }

  get position(): number {
    return 0.5 + this.place / this.range;
  }

  push({ at, dt, force, rate }: MotionSample): void {
    this.at = at;
    const turn = rate ?? [0, 0, 0];
    if (!this.gravity || dt > GAP) {
      this.gravity = force;
      this.aim();
      this.rest = new RestDetector();
      this.speed = this.velocity = this.lastPush = this.resting = this.sinceRest = this.beyond = 0;
      this.lastRate = turn;
      return;
    }
    const mean = mix(this.lastRate, turn, 0.5);
    this.gravity = keepInRoom(this.gravity, mean, dt);
    this.right = keepInRoom(this.right, mean, dt);
    this.lastRate = turn;

    if (this.rest.push(dt, force, turn)) {
      this.stop(dt, force);
      return;
    }
    this.resting = 0;
    this.sinceRest += dt;
    const pushed = dot(add(force, this.gravity, -1), this.right);
    const before = this.speed;
    this.speed += ((this.lastPush + pushed) / 2) * dt;
    if (this.sinceRest > LONG) {
      this.speed *= Math.exp(-dt / FADE);
      this.gravity = mix(this.gravity, force, 1 - Math.exp(-dt / CORRECTION));
    }
    this.lastPush = pushed;
    this.move(((before + this.speed) / 2 + mean[2] * ARM) * dt);
    this.velocity = (this.speed + turn[2] * ARM) / this.range;
  }

  centre(): void {
    this.take(0.5);
  }

  /** Goes on from this paddle position. */
  take(position: number): void {
    this.place = (position - 0.5) * this.range;
    this.beyond = 0;
  }

  private stop(dt: number, force: Vec): void {
    if (!this.resting) {
      // At the edge the error is in the part beyond it, so the paddle stays there.
      const error = -(this.speed * this.sinceRest) / 2;
      const left = this.beyond + error;
      if (this.beyond * left <= 0) this.move(left);
      this.beyond = 0;
    }
    this.resting += dt;
    this.sinceRest = 0;
    this.speed = this.velocity = this.lastPush = 0;
    this.gravity = mix(this.gravity!, force, Math.max(dt / REST_AVERAGE, Math.min(1, dt / this.resting)));
    this.aim();
  }

  /** "Right" is where the screen's right-hand side points, seen from above. */
  private aim(): void {
    const up = normalize(this.gravity!);
    const flat = add([1, 0, 0], up, -up[0]);
    if (length(flat) > 0.2) this.right = normalize(flat);
  }

  private move(way: number): void {
    const edge = this.range / 2;
    const wanted = this.place + way;
    this.place = Math.max(-edge, Math.min(edge, wanted));
    this.beyond += wanted - this.place;
  }
}
