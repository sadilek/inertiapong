import { expect, test } from 'vitest';
import { SampleClock } from '../src/clock.ts';
import { Follower } from '../src/follow.ts';
import { toScreen, upFromAngles } from '../src/motion.ts';

const close = (a: readonly number[], b: readonly number[]) => a.forEach((x, i) => expect(x).toBeCloseTo(b[i]));

test('"up" follows from the angles of deviceorientation', () => {
  close(upFromAngles(0, 0), [0, 0, 1]); // flat on the table
  close(upFromAngles(90, 0), [0, 1, 0]); // upright
  close(upFromAngles(0, 90), [-1, 0, 0]); // on its right edge
});

test('screen axes follow the turned phone', () => {
  // Turned to the left: the top edge of the phone points left, its right edge up.
  close(toScreen([0, 1, 0], 90), [-1, 0, 0]);
  close(toScreen([1, 0, 0], 90), [0, 1, 0]);
  close(toScreen([1, 2, 3], 180), [-1, -2, 3]);
});

test('uneven arrivals become even steps, without falling behind', () => {
  const clock = new SampleClock();
  const jitter = [0, 4, -3, 5, -4, 2, -2, 3];
  const steps: number[] = [];
  let last = 0;
  for (let i = 0; i < 400; i++) {
    const arrived = 1000 + (i * 1000) / 60 + jitter[i % jitter.length];
    const { at, dt } = clock.tick(arrived);
    if (i > 100) steps.push(dt * 1000);
    last = at - arrived;
  }
  expect(Math.max(...steps) - Math.min(...steps)).toBeLessThan(2.5);
  expect(Math.abs(last)).toBeLessThan(6);
});

test('a long pause shows up as a gap', () => {
  const clock = new SampleClock();
  expect(clock.tick(1000).dt).toBe(Infinity);
  clock.tick(1016);
  expect(clock.tick(6016)).toEqual({ at: 6016, dt: 5 });
});

test('the paddle looks ahead while moving and stands still while the hand trembles', () => {
  const moving = new Follower();
  let shown = 0;
  for (let t = 0; t <= 300; t += 1000 / 60) shown = moving.show({ at: t, position: t / 1000, velocity: 1 }, t);
  expect(shown).toBeGreaterThan(0.3);
  expect(shown).toBeLessThan(0.34);

  const resting = new Follower();
  const positions = Array.from({ length: 60 }, (_, i) =>
    resting.show({ at: i * 16, position: 0.5 + 0.004 * Math.sin(i), velocity: 0.05 * Math.cos(i) }, i * 16),
  );
  const settled = positions.slice(20);
  expect(Math.max(...settled) - Math.min(...settled)).toBeLessThan(0.001);
});
