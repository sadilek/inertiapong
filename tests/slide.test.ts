import { expect, test } from 'vitest';
import { HAND, Phone, SHAKY, Sensor, TABLE, rng, type Holding } from '../scripts/model.ts';
import { Slide } from '../src/slide.ts';

const hold = (holding: Holding, seed = 1, range = 10) => {
  const r = rng(seed);
  const slide = new Slide(range);
  return { phone: new Phone(r, holding), sensor: new Sensor(r), slide, paddle: () => (slide.position - 0.5) * range };
};

test.each([TABLE, HAND, SHAKY])('the paddle goes along with a brisk push $name', (holding) => {
  for (let seed = 1; seed <= 10; seed++) {
    const { phone, sensor, slide, paddle } = hold(holding, seed);
    sensor.feed(phone, slide, 1);
    const before = paddle();
    phone.push.strokes.push({ start: 1, duration: 0.3, by: 0.04 });
    sensor.feed(phone, slide, 1.7);
    // The phone goes to the right, and so does the paddle, by as much.
    expect(paddle() - before).toBeGreaterThan(0.02);
    expect(Math.abs(paddle() - before - phone.slid(1, 1.7))).toBeLessThan(0.012);
  }
});

test('it knows how fast the paddle is', () => {
  for (let seed = 1; seed <= 10; seed++) {
    const { phone, sensor, slide } = hold(HAND, seed);
    phone.push.strokes.push({ start: 1, duration: 0.3, by: 0.04 });
    sensor.feed(phone, slide, 1.15);
    // The display runs ahead of the sensor by this.
    const speed = phone.slid(1.14, 1.15) / 0.01;
    expect(Math.abs(slide.velocity * slide.range - speed)).toBeLessThan(speed * 0.25);
  }
});

test('it goes on from a given position', () => {
  const slide = new Slide(0.055);
  slide.take(0.7);
  expect(slide.position).toBeCloseTo(0.7);
});

test.each([TABLE, HAND, SHAKY])('the paddle stands still while the phone rests $name', (holding) => {
  const { phone, sensor, slide, paddle } = hold(holding);
  sensor.feed(phone, slide, 2);
  const before = paddle();
  sensor.feed(phone, slide, 30);
  expect(Math.abs(paddle() - before)).toBeLessThan(0.01);
});

test('tilting without pushing hardly moves the paddle', () => {
  const { phone, sensor, slide, paddle } = hold(HAND);
  sensor.feed(phone, slide, 1);
  phone.tilt.strokes.push({ start: 1, duration: 0.4, by: 0.35 });
  sensor.feed(phone, slide, 2);
  // The hand of the model moves by 2 cm while it tilts by 20 degrees.
  expect(Math.abs(paddle())).toBeLessThan(0.05);
});

test('the paddle stops at the edge and comes back with the phone', () => {
  const { phone, sensor, slide } = hold(TABLE, 1, 0.2);
  sensor.feed(phone, slide, 1);
  phone.push.strokes.push({ start: 1, duration: 0.5, by: 0.25 });
  sensor.feed(phone, slide, 2);
  expect(slide.position).toBe(1);
  phone.push.strokes.push({ start: 2, duration: 0.35, by: -0.1 });
  sensor.feed(phone, slide, 3);
  expect(slide.position).toBeGreaterThan(0.4);
  expect(slide.position).toBeLessThan(0.6);
});

test('after a gap in the data it starts from rest', () => {
  const { phone, sensor, slide } = hold(TABLE, 1, 0.2);
  sensor.feed(phone, slide, 1);
  phone.push.strokes.push({ start: 1, duration: 0.4, by: 0.1 });
  sensor.feed(phone, slide, 1.2);
  const before = slide.position;
  slide.push({ at: 0, dt: 5, force: [0, 0, 9.8], rate: [0, 0, 0] });
  for (let i = 0; i < 30; i++) slide.push({ at: 0, dt: 1 / 60, force: [0, 0, 9.8], rate: [0, 0, 0] });
  expect(slide.position).toBeCloseTo(before);
});
