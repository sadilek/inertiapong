/** A simulated hand holding a simulated phone, for the simulation and the tests. */
import { SampleClock } from '../src/clock.ts';
import type { Control, Pose } from '../src/control.ts';
import { add, cross, dot, scale, type Vec } from '../src/vector.ts';

const G = 9.81;
export const DEG = Math.PI / 180;
export type Random = () => number;
export function rng(seed: number): Random {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
/** Standard normal, near enough. */
export const gauss = (r: Random) => (r() + r() + r() + r() - 2) * 1.73;
const gauss3 = (r: Random, s: number): Vec => [gauss(r) * s, gauss(r) * s, gauss(r) * s];

// ---------------------------------------------------------------- the hand

export interface Holding {
  name: string;
  /** Pitch of the phone in degrees, 0 is flat. */
  pitch: number;
  /** Trembling, 1 is a normal steady hand, 0 a phone on the table. */
  tremor: number;
  /** Degrees the phone turns by accident per metre of sideways motion. */
  twist: number;
  /** Rattling in m/s² while the phone slides over something. */
  rattle: number;
}
export const TABLE: Holding = { name: 'on the table', pitch: 0, tremor: 0, twist: 30, rattle: 0.4 };
export const HAND: Holding = { name: 'in the hand', pitch: 45, tremor: 1, twist: 120, rattle: 0 };
export const SHAKY: Holding = { name: 'in a shaky hand', pitch: 45, tremor: 2.5, twist: 200, rattle: 0 };

/** Smooth movement from 0 to 1, as human arms do it (minimum jerk). */
const reachOut = (s: number) => (s <= 0 ? 0 : s >= 1 ? 1 : s ** 3 * (10 - 15 * s + 6 * s ** 2));

/** One quantity the player controls: way in m or angle in rad. */
class Motion {
  strokes: { start: number; duration: number; by: number }[] = [];
  at(t: number): number {
    let x = 0;
    for (const s of this.strokes) x += s.by * reachOut((t - s.start) / s.duration);
    return x;
  }
}

class Wobble {
  private readonly waves: { hz: number; phase: number; size: number }[];
  constructor(r: Random, sizes: [hz: number, size: number][]) {
    this.waves = sizes.map(([hz, size]) => ({ hz: hz * (0.9 + 0.2 * r()), phase: r() * 7, size }));
  }
  at(t: number): number {
    return this.waves.reduce((sum, w) => sum + w.size * Math.sin(2 * Math.PI * w.hz * t + w.phase), 0);
  }
}

export class Phone {
  readonly push = new Motion();
  readonly tilt = new Motion();
  readonly holding: Holding;
  private readonly sway: Wobble[];
  private readonly shake: Wobble[];

  constructor(r: Random, holding: Holding) {
    this.holding = holding;
    // Slow swaying of the arm plus the 8 to 10 Hz trembling every hand has.
    this.sway = [0, 1, 2].map(() => new Wobble(r, [[0.35, 0.0015], [1.1, 0.0004], [4, 0.00005], [9, 0.000025]]));
    this.shake = [0, 1, 2].map(() => new Wobble(r, [[0.4, 0.4 * DEG], [1.5, 0.12 * DEG], [5, 0.03 * DEG], [9, 0.02 * DEG]]));
  }

  /** Phone axes in room coordinates: x right, y ahead, z up. */
  axes(t: number): [Vec, Vec, Vec] {
    const { pitch, tremor, twist } = this.holding;
    const x = this.push.at(t);
    const roll = this.tilt.at(t) + (x * twist * DEG) / 2 + tremor * this.shake[0].at(t);
    const yaw = -x * twist * DEG + tremor * this.shake[1].at(t);
    const p = pitch * DEG + tremor * this.shake[2].at(t) + 0.3 * x * twist * DEG;
    const turn = (v: Vec): Vec => {
      const a: Vec = [v[0], v[1] * Math.cos(p) - v[2] * Math.sin(p), v[1] * Math.sin(p) + v[2] * Math.cos(p)];
      const b: Vec = [a[0] * Math.cos(roll) + a[2] * Math.sin(roll), a[1], -a[0] * Math.sin(roll) + a[2] * Math.cos(roll)];
      return [b[0] * Math.cos(yaw) - b[1] * Math.sin(yaw), b[0] * Math.sin(yaw) + b[1] * Math.cos(yaw), b[2]];
    };
    return [turn([1, 0, 0]), turn([0, 1, 0]), turn([0, 0, 1])];
  }

  /** The middle of the phone. */
  private middle(t: number): Vec {
    const { tremor } = this.holding;
    // Whoever tilts a phone also moves it a little.
    const x = this.push.at(t) + 0.06 * this.tilt.at(t);
    return [x + tremor * this.sway[0].at(t), tremor * this.sway[1].at(t), tremor * this.sway[2].at(t)];
  }

  /** Where the sensor is. It does not sit in the middle, so turning also moves it. */
  place(t: number): Vec {
    const [ex, ey] = this.axes(t);
    return add(add(this.middle(t), ex, 0.02), ey, 0.05);
  }

  /** Where the lens is. */
  lens(t: number): Vec {
    const [ex, ey] = this.axes(t);
    return add(add(this.middle(t), ex, 0.01), ey, 0.053);
  }

  /** The middle of the line on which the player's paddle is drawn. */
  row(t: number): Vec {
    return add(this.middle(t), this.axes(t)[1], -0.048);
  }

  /** Way of that line along itself in m. The paddle should go as far on the display. */
  slid(from: number, to: number): number {
    const steps = Math.max(1, Math.ceil((to - from) * 240));
    let sum = 0;
    for (let i = 0; i < steps; i++) {
      const a = from + ((to - from) * i) / steps;
      const b = from + ((to - from) * (i + 1)) / steps;
      sum += dot(add(this.row(b), this.row(a), -1), this.axes((a + b) / 2)[0]);
    }
    return sum;
  }

  sense(t: number): { force: Vec; rate: Vec } {
    const h = 0.001;
    const a = scale(add(add(this.place(t - h), this.place(t), -2), this.place(t + h)), 1 / h ** 2);
    const felt: Vec = [a[0], a[1], a[2] + G];
    const e = this.axes(t);
    const before = this.axes(t - h);
    const after = this.axes(t + h);
    const turn = scale(e.reduce<Vec>((sum, _, i) => add(sum, cross(e[i], add(after[i], before[i], -1))), [0, 0, 0]), 1 / (4 * h));
    return {
      force: [dot(felt, e[0]), dot(felt, e[1]), dot(felt, e[2])],
      rate: [dot(turn, e[0]), dot(turn, e[1]), dot(turn, e[2])],
    };
  }
}

// ---------------------------------------------------------------- the sensor

const round = (v: Vec, step: number): Vec => [
  Math.round(v[0] / step) * step, Math.round(v[1] / step) * step, Math.round(v[2] / step) * step,
];

export class Sensor {
  private readonly clock = new SampleClock();
  private readonly offset: Vec;
  private readonly drift: Vec;
  private readonly forceScale: number;
  private readonly rateScale: number;
  private readonly r: Random;
  private readonly rounding: boolean;
  private next = 0;

  constructor(r: Random, rounding = true) {
    this.r = r;
    this.rounding = rounding;
    this.offset = gauss3(r, 0.12);
    this.drift = gauss3(r, 0.15 * DEG);
    this.forceScale = 1 + 0.01 * gauss(r);
    this.rateScale = 1 + 0.01 * gauss(r);
  }

  /** Delivers everything that has arrived by `now` (s). */
  feed(phone: Phone, control: Control, now: number): void {
    const { r } = this;
    while (this.next <= now) {
      // The browser polls the latest reading, which is up to 10 ms old.
      const t = this.next - 0.002 - 0.008 * r();
      const { force, rate } = phone.sense(t);
      const sliding = Math.abs(phone.push.at(t) - phone.push.at(t - 0.01)) > 0.0002;
      const noise = gauss3(r, 0.02 + (sliding ? phone.holding.rattle : 0));
      const f = add(add(scale(force, this.forceScale), this.offset), noise);
      const w = add(add(scale(rate, this.rateScale), this.drift), gauss3(r, 0.05 * DEG));
      const time = this.clock.tick(this.next * 1000);
      control.push({
        ...time,
        force: this.rounding ? round(f, 0.1) : f,
        rate: this.rounding ? round(w, 0.1 * DEG) : w,
      });
      this.next += Math.max(0.004, 1 / 60 + 0.0015 * gauss(r)) + (r() < 0.004 ? 1 / 60 : 0);
    }
  }
}

// ---------------------------------------------------------------- the camera

/** Room axes of the model (z up) to those of WebXR (y up). */
const toWebXr = (v: Vec): Vec => [v[0], v[2], -v[1]];

/** Delivers poses as Chrome does on Android: 30 a second, late, with small errors. */
export class Camera {
  private readonly r: Random;
  private readonly clock = new SampleClock(1000 / 30);
  private readonly scale: number;
  private drift: Vec = [0, 0, 0];
  private next = 0;
  /** Age of a picture when its pose arrives, in s. */
  readonly delay: number;
  /** Nothing is delivered while true, as if a finger covered the lens. */
  covered = false;

  constructor(r: Random) {
    this.r = r;
    this.delay = 0.05 + 0.06 * r();
    this.scale = 1 + 0.015 * gauss(r);
  }

  /** Delivers everything that has arrived by `now` (s). */
  feed(phone: Phone, see: (pose: Pose) => void, now: number): void {
    const { r } = this;
    while (this.next <= now) {
      const t = this.next - this.delay;
      const { at } = this.clock.tick(this.next * 1000);
      this.drift = add(this.drift, gauss3(r, 0.0001));
      const lens = add(add(scale(phone.lens(t), this.scale), this.drift), gauss3(r, 0.0005));
      const turn = gauss3(r, 0.05 * DEG);
      const [x, y, z] = phone.axes(t).map((axis) => toWebXr(add(axis, cross(turn, axis))));
      if (!this.covered) see({ at, lens: toWebXr(lens), axes: [x, y, z] });
      this.next += Math.max(0.01, 1 / 30 + 0.003 * gauss(r)) + (r() < 0.02 ? 1 / 30 : 0);
    }
  }
}
