import { expect, test } from 'vitest';
import { Camera, DEG, HAND, Phone, SHAKY, Sensor, rng, type Holding } from '../scripts/model.ts';
import { readPose } from '../src/camera.ts';
import { Room } from '../src/room.ts';
import { metres } from '../src/size.ts';

const hold = (holding: Holding, seed: number, range = 10, withSensor = true) => {
  const r = rng(seed);
  const phone = new Phone(r, holding);
  const sensor = new Sensor(r);
  const camera = new Camera(r);
  const room = new Room(range);
  let now = 0;
  const feed = (until: number) => {
    for (; now < until; now += 0.004) {
      if (withSensor) sensor.feed(phone, room, now);
      camera.feed(phone, (pose) => room.see(pose), now);
    }
  };
  return { phone, camera, room, feed, paddle: () => (room.position - 0.5) * range };
};

test.each([
  [HAND, 0.25], [HAND, 0.6], [HAND, 3], [SHAKY, 0.25], [SHAKY, 0.6], [SHAKY, 3],
])('the paddle goes along with the phone $0.name, 4 cm in $1 s', (holding, duration) => {
  for (let seed = 1; seed <= 10; seed++) {
    const { phone, feed, paddle } = hold(holding, seed);
    feed(3);
    const before = paddle();
    phone.push.strokes.push({ start: 3, duration, by: 0.04 });
    feed(3.4 + duration);
    // The phone goes to the right, and so does the paddle, by as much.
    expect(paddle() - before).toBeGreaterThan(0.02);
    expect(Math.abs(paddle() - before - phone.slid(3, 3.4 + duration))).toBeLessThan(0.006);
  }
});

test('it knows how fast the paddle is', () => {
  for (let seed = 1; seed <= 10; seed++) {
    const { phone, room, feed } = hold(HAND, seed);
    phone.push.strokes.push({ start: 3, duration: 0.3, by: 0.04 });
    feed(3.15);
    // The display runs ahead of the sensor by this.
    const speed = phone.slid(3.14, 3.15) / 0.01;
    expect(Math.abs(room.velocity * room.range - speed)).toBeLessThan(speed * 0.25);
  }
});

test('it does not drift away in two minutes', () => {
  const { phone, feed, paddle } = hold(HAND, 2);
  feed(3);
  const before = paddle();
  for (let t = 3; t < 120; t += 1.5) phone.push.strokes.push({ start: t, duration: 0.5, by: Math.floor(t / 1.5) % 2 ? 0.04 : -0.04 });
  feed(122);
  expect(Math.abs(paddle() - before - phone.slid(3, 122))).toBeLessThan(0.015);
});

test('it finds out how old the pictures are', () => {
  for (let seed = 1; seed <= 8; seed++) {
    const { phone, camera, room, feed } = hold(HAND, seed);
    for (let t = 1; t < 20; t += 1.2) phone.push.strokes.push({ start: t, duration: 0.4, by: Math.floor(t / 1.2) % 2 ? 0.04 : -0.04 });
    feed(20);
    // The sensor's own readings are a few ms old as well.
    expect(Math.abs(room.delay - camera.delay * 1000)).toBeLessThan(15);
  }
});

test('turning the phone about the paddle leaves the paddle alone', () => {
  // Turns by 30 degrees about the line of the paddle, 10 cm below the lens.
  const room = new Room(10);
  for (let i = 0; i <= 60; i++) {
    const a = (Math.min(i, 30) * DEG);
    const y = [-Math.sin(a), 0, -Math.cos(a)] as const;
    room.see({ at: 1000 + (i * 1000) / 30, lens: [y[0] * 0.1, 0, y[2] * 0.1], axes: [[Math.cos(a), 0, -Math.sin(a)], y, [0, 1, 0]] });
  }
  expect(Math.abs(room.position - 0.5) * 10).toBeLessThan(0.002);
});

test('the camera alone is enough if no motion data arrive', () => {
  const { phone, feed, paddle } = hold(HAND, 4, 10, false);
  feed(3);
  const before = paddle();
  phone.push.strokes.push({ start: 3, duration: 0.6, by: 0.04 });
  feed(4.5);
  expect(Math.abs(paddle() - before - phone.slid(3, 4.5))).toBeLessThan(0.006);
});

test('it notices a covered lens and goes on from where the paddle is', () => {
  const { phone, camera, room, feed } = hold(HAND, 5, 0.055);
  feed(3);
  expect(room.tracks(3000)).toBe(true);
  camera.covered = true;
  feed(3.5);
  expect(room.tracks(3500)).toBe(false);
  phone.push.strokes.push({ start: 3.5, duration: 0.5, by: 0.1 });
  feed(5);
  room.take(0.7);
  camera.covered = false;
  feed(5.3);
  expect(room.tracks(5300)).toBe(true);
  expect(Math.abs(room.position - 0.7)).toBeLessThan(0.1);
});

test('a jump of the camera to another place does not move the paddle', () => {
  const room = new Room(0.055);
  const axes = [[1, 0, 0], [0, 0, -1], [0, 1, 0]] as const;
  for (let i = 0; i < 90; i++) room.see({ at: 1000 + (i * 1000) / 30, lens: [i < 45 ? 0 : 0.4, 0, 0], axes });
  expect(room.position).toBeCloseTo(0.5);
});

test('reads the matrix of WebXR by columns', () => {
  const pose = readPose(5, [1, 2, 3, 0, 4, 5, 6, 0, 7, 8, 9, 0, 10, 11, 12, 1]);
  expect(pose).toEqual({ at: 5, lens: [10, 11, 12], axes: [[1, 2, 3], [4, 5, 6], [7, 8, 9]] });
});

test('knows the size of common displays to about 10 %', () => {
  expect(metres(412, { width: 412, height: 892 })).toBeCloseTo(0.0714, 2); // Pixel 7 Pro
  expect(metres(393, { width: 393, height: 852 })).toBeCloseTo(0.065, 2); // iPhone 15
  expect(metres(1024, { width: 1024, height: 1366 })).toBeCloseTo(0.197, 2); // iPad Pro 12.9
});
