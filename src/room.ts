import { GAP, type Control, type MotionSample, type Pose } from './control.ts';
import { add, cross, dot, keepInRoom, length, mix, scale, type Vec } from './vector.ts';

const GRAVITY = 9.81;
/** Without a new pose for this many ms, the camera has lost its hold. */
const LOST = 250;
/** Without motion data for this many ms, the camera has to do it alone. */
const SILENT = 100;
/** How fast camera and motion sensor are brought together, in rad/s. */
const PULL = 6;
/** The same without motion data. */
const PULL_ALONE = 20;
/** Time constant in s with which gravity follows the camera's idea of "up". */
const LEVEL = 0.5;
/** No hand is faster, in m/s. The camera has changed its mind about where it is. */
const MAX_SPEED = 2.5;
/** How long the past is kept, in ms. */
const PAST = 400;

/** Delays that are tried, in ms, and the one assumed at first. */
const STEP = 10;
const DELAYS = Array.from({ length: 15 }, (_, i) => 20 + i * STEP);
const DELAY = 60;
/** Time constant in s with which old comparisons are forgotten. */
const MEMORY = 6;
/** Below this sum of squared turns (rad²) the comparison says nothing. */
const ENOUGH = (3 * Math.PI / 180) ** 2;

/** What the motion sensors said at some time in ms. */
interface Moment {
  at: number;
  /** Way of the phone in m. */
  way: number;
  /** Sum of all turning so far, in rad about the screen's axes. */
  turned: Vec;
}

/**
 * The paddle goes along with the phone, measured by the camera and the motion
 * sensors together.
 *
 * The browser gets the phone's pose in the room from the camera (see camera.ts).
 * It does not drift, but it comes only 30 times a second and tells where the phone
 * was a moment ago. The motion sensors are prompt, but drift. So the motion sensors
 * carry the position forward, and each pose is compared with where they had put the
 * phone at the time of the picture. The difference corrects position, speed and
 * the error of the acceleration.
 *
 * How old a picture is differs from phone to phone. Both sides measure how the
 * phone turns, so the delay is the one with which the two agree best.
 */
export class Room implements Control {
  /** Way of the paddle in m from one edge of the court to the other. */
  range: number;
  /** How far below the lens the player's paddle is drawn, in m. */
  arm: number;
  at = 0;
  /** Age in ms of a picture when its pose arrives. */
  delay = DELAY;

  /** Way of the phone to the right in m, without limits. */
  private way = 0;
  /** The same since the paddle was in the middle, limited to the court. */
  private place = 0;
  private speed = 0;
  /** Error of the acceleration along the screen's x axis, in m/s². */
  private error = 0;
  private turning = 0;
  private gravity: Vec | null = null;
  private rate: Vec = [0, 0, 0];
  private turned: Vec = [0, 0, 0];
  private sampledAt = -Infinity;
  private past: Moment[] = [];

  private pose: (Pose & { row: Vec }) | null = null;
  /** Way of the phone in m according to the camera. */
  private seen = 0;
  private readonly costs = DELAYS.map(() => 0);
  private compared = 0;

  constructor(range: number, arm = 0.1) {
    this.range = range;
    this.arm = arm;
  }

  get position(): number {
    return 0.5 + this.place / this.range;
  }

  get velocity(): number {
    return (this.speed + this.turning * this.arm) / this.range;
  }

  /** Whether the camera knows where the phone is. */
  tracks(now: number): boolean {
    return this.pose !== null && now - this.pose.at < LOST;
  }

  centre(): void {
    this.take(0.5);
  }

  /** Goes on from this paddle position. */
  take(position: number): void {
    this.place = (position - 0.5) * this.range;
  }

  push({ at, dt, force, rate }: MotionSample): void {
    // Without a gyroscope, gravity and motion cannot be told apart.
    if (!rate) return;
    this.sampledAt = at;
    if (dt > GAP) this.gravity = null;
    const mean = mix(this.rate, rate, 0.5);
    this.rate = rate;
    if (this.gravity) this.gravity = keepInRoom(this.gravity, mean, dt);
    if (dt <= GAP) this.turned = add(this.turned, mean, dt);
    this.turning = mean[2];
    this.advance(at, this.gravity ? force[0] - this.gravity[0] : 0);
  }

  see(pose: Pose): void {
    const row = add(pose.lens, pose.axes[1], -this.arm);
    const before = this.pose;
    this.pose = { ...pose, row };
    const alone = pose.at - this.sampledAt > SILENT;
    if (alone) {
      this.turning = 0;
      this.advance(pose.at, 0);
    }
    const dt = before ? (pose.at - before.at) / 1000 : Infinity;
    const taken = pose.at - (alone ? 0 : this.delay);
    if (!before || dt > LOST / 1000) {
      this.seen = this.then(taken)?.way ?? this.way;
      this.speed = this.error = 0;
      return;
    }
    if (dt <= 0) return;
    const step = add(row, before.row, -1);
    if (length(step) < MAX_SPEED * Math.max(dt, 1 / 30)) this.seen += dot(step, mix(before.axes[0], pose.axes[0], 0.5));

    this.level(pose, taken, dt);
    this.correct(taken, dt, alone ? PULL_ALONE : PULL);
    if (!alone) this.compare(before, pose, dt);
  }

  /** Carries the position forward to the time `at`. */
  private advance(at: number, acceleration: number): void {
    const dt = (at - this.at) / 1000;
    if (dt <= 0) return;
    this.at = at;
    if (dt <= GAP) {
      const gain = (acceleration - this.error) * dt;
      this.move((this.speed + gain / 2 + this.turning * this.arm) * dt);
      this.speed += gain;
    } else {
      this.speed = 0;
      this.past = [];
    }
    this.past.push({ at, way: this.way, turned: this.turned });
    while (this.past[0].at < at - PAST) this.past.shift();
  }

  private move(way: number): void {
    const edge = this.range / 2;
    this.way += way;
    this.place = Math.max(-edge, Math.min(edge, this.place + way));
  }

  /** What the motion sensors had said at that time. */
  private then(at: number): Moment | null {
    const next = this.past.findIndex((m) => m.at >= at);
    if (next <= 0) return next === 0 && this.past[0].at === at ? this.past[0] : null;
    const [a, b] = [this.past[next - 1], this.past[next]];
    const share = (at - a.at) / (b.at - a.at);
    return { at, way: a.way + (b.way - a.way) * share, turned: mix(a.turned, b.turned, share) };
  }

  /** The camera knows exactly where "up" is, also while the hand pushes. */
  private level(pose: Pose, taken: number, dt: number): void {
    const then = this.then(taken);
    if (!then) return;
    let up: Vec = [pose.axes[0][1], pose.axes[1][1], pose.axes[2][1]];
    up = keepInRoom(up, add(this.turned, then.turned, -1), 1);
    const gravity = scale(up, GRAVITY);
    this.gravity = this.gravity ? mix(this.gravity, gravity, 1 - Math.exp(-dt / LEVEL)) : gravity;
  }

  /** A critically damped filter of third order, applied at the time of the picture. */
  private correct(taken: number, dt: number, pull: number): void {
    const then = this.then(taken);
    if (!then) return;
    const off = this.seen - then.way;
    const keep = Math.exp(-pull * dt);
    const way = (1 - keep ** 3) * off;
    const speed = (1.5 * (1 - keep ** 2) * (1 - keep) * off) / dt;
    for (const moment of this.past) if (moment.at >= taken) moment.way += way + (speed * (moment.at - taken)) / 1000;
    const total = way + (speed * (this.at - taken)) / 1000;
    this.move(total);
    this.speed += speed;
    this.error -= (1 - keep) ** 3 * off / dt ** 2;
  }

  private compare(before: Pose, pose: Pose, dt: number): void {
    if (!this.then(before.at - DELAYS[DELAYS.length - 1]) || !this.then(pose.at - DELAYS[0])) return;
    const inRoom = pose.axes.reduce<Vec>((sum, axis, i) => add(sum, cross(before.axes[i], axis), 0.5), [0, 0, 0]);
    const seen: Vec = [dot(inRoom, pose.axes[0]), dot(inRoom, pose.axes[1]), dot(inRoom, pose.axes[2])];
    const keep = Math.exp(-dt / MEMORY);
    DELAYS.forEach((delay, i) => {
      const felt = add(this.then(pose.at - delay)!.turned, this.then(before.at - delay)!.turned, -1);
      this.costs[i] = this.costs[i] * keep + length(add(seen, felt, -1)) ** 2;
    });
    this.compared = this.compared * keep + length(seen) ** 2;
    if (this.compared < ENOUGH) return;

    const best = this.costs.indexOf(Math.min(...this.costs));
    // The lowest point of the parabola through the best delay and its neighbours.
    const [a, b, c] = [this.costs[best - 1], this.costs[best], this.costs[best + 1]];
    const shift = a === undefined || c === undefined ? 0 : (a - c) / (2 * (a - 2 * b + c) || 1);
    this.delay += 0.05 * (DELAYS[best] + shift * STEP - this.delay);
  }
}
