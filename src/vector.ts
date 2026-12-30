export type Vec = readonly [number, number, number];

export const dot = (a: Vec, b: Vec): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const length = (a: Vec): number => Math.hypot(a[0], a[1], a[2]);
export const scale = (a: Vec, s: number): Vec => [a[0] * s, a[1] * s, a[2] * s];
/** a + b * s */
export const add = (a: Vec, b: Vec, s = 1): Vec => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s];
export const mix = (a: Vec, b: Vec, share: number): Vec => add(a, add(b, a, -1), share);
export const cross = (a: Vec, b: Vec): Vec => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
export const normalize = (a: Vec): Vec => scale(a, 1 / (length(a) || 1));

/**
 * How a direction that is fixed in the room looks from the phone after the
 * phone has turned at `rate` (rad/s, in phone axes) for `dt` seconds.
 */
export function keepInRoom(a: Vec, rate: Vec, dt: number): Vec {
  const speed = length(rate);
  if (speed * dt < 1e-9) return a;
  const axis = scale(rate, -1 / speed);
  const cos = Math.cos(speed * dt);
  const sin = Math.sin(speed * dt);
  return add(add(scale(a, cos), cross(axis, a), sin), axis, dot(axis, a) * (1 - cos));
}
