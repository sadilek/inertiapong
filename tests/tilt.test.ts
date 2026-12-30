import { expect, test } from 'vitest';
import { DEG, HAND, Phone, Sensor, TABLE, rng, type Holding } from '../scripts/model.ts';
import { Tilt } from '../src/tilt.ts';

const REACH = 15 * DEG;
const hold = (holding: Holding, seed = 1) => {
  const r = rng(seed);
  return { phone: new Phone(r, holding), sensor: new Sensor(r), tilt: new Tilt(REACH) };
};

test.each([0, 45, 80])('at a pitch of %i°, tilting to the right by the full reach moves the paddle to the right edge', (pitch) => {
  const { phone, sensor, tilt } = hold({ ...HAND, pitch });
  sensor.feed(phone, tilt, 1);
  phone.tilt.strokes.push({ start: 1, duration: 0.3, by: REACH });
  sensor.feed(phone, tilt, 1.5);
  expect(tilt.position).toBeGreaterThan(0.94);
  expect(tilt.position).toBeLessThan(1.06);
});

test('it does not drift, not even in ten minutes', () => {
  const { phone, sensor, tilt } = hold(TABLE);
  sensor.feed(phone, tilt, 1);
  const before = tilt.position;
  sensor.feed(phone, tilt, 600);
  expect(Math.abs(tilt.position - before)).toBeLessThan(0.02);
});

test('pushing the phone sideways hardly moves the paddle', () => {
  const { phone, sensor, tilt } = hold({ ...TABLE, twist: 0 });
  sensor.feed(phone, tilt, 1);
  const before = tilt.position;
  phone.push.strokes.push({ start: 1, duration: 0.35, by: 0.15 });
  let most = 0;
  for (let t = 1; t < 2; t += 0.02) {
    sensor.feed(phone, tilt, t);
    most = Math.max(most, Math.abs(tilt.position - before));
  }
  expect(most).toBeLessThan(0.06);
});

test('setting the middle works in a tilted pose', () => {
  const { phone, sensor, tilt } = hold(TABLE);
  phone.tilt.strokes.push({ start: 0, duration: 0.3, by: 10 * DEG });
  sensor.feed(phone, tilt, 1);
  expect(tilt.position).toBeGreaterThan(0.8);
  tilt.centre();
  sensor.feed(phone, tilt, 1.2);
  expect(tilt.position).toBeCloseTo(0.5, 1);
});

test('it also works without a gyroscope', () => {
  const tilt = new Tilt(REACH);
  const lean = 10 * DEG;
  for (let i = 0; i < 60; i++)
    tilt.push({ at: i * 16, dt: i ? 0.016 : Infinity, force: [-9.81 * Math.sin(lean), 0, 9.81 * Math.cos(lean)], rate: null });
  expect(tilt.position).toBeCloseTo(0.5 + 10 / 30, 2);
});
