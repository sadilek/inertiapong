import { expect, test } from 'vitest';
import { rng } from '../scripts/model.ts';
import { Timing, isReport, quantile } from '../src/timing.ts';

/** Two phones send 60 packets a second. The clock of b is `ahead` of the clock of a. */
function exchange({ there = 5, back = 5, jitter = 0, loss = 0, ahead = 123456, seconds = 10, pause = 0 } = {}) {
  const random = rng(7);
  const a = new Timing();
  const b = new Timing();
  const events: { at: number; run: () => void }[] = [];
  for (let at = 0; at < seconds * 1000; at += 1000 / 60) {
    // During the pause everything is held up, then it arrives at once.
    const held = pause && at > 5000 && at < 5000 + pause ? 5000 + pause - at : 0;
    for (const [from, to, way, sent, seen] of [[a, b, there, 0, ahead], [b, a, back, ahead, 0]] as const) {
      const start = at + (from === b ? 8 : 0);
      const arrives = start + way + held + jitter * -Math.log(1 - random());
      const lost = random() < loss;
      events.push({
        at: start,
        run: () => {
          const packet = from.packet(start + sent);
          if (!lost) events.push({ at: arrives, run: () => to.receive(packet.buffer, arrives + seen) });
        },
      });
    }
  }
  while (events.length) {
    let next = 0;
    for (let i = 1; i < events.length; i++) if (events[i].at < events[next].at) next = i;
    events.splice(next, 1)[0].run();
  }
  return { a, b };
}

test('finds the difference of the clocks and the time in one direction', () => {
  const { a, b } = exchange({ jitter: 4 });
  expect(Math.abs(a.offset - 123456)).toBeLessThan(1);
  expect(Math.abs(b.offset + 123456)).toBeLessThan(1);
  const report = a.report()!;
  expect(report.usual).toBeGreaterThan(6.5);
  expect(report.usual).toBeLessThan(9);
  expect(report.most).toBeGreaterThan(18);
  expect(report.lost).toBe(0);
});

test('uneven directions shift the clocks by no more than half of the round trip', () => {
  const { a } = exchange({ there: 2, back: 20 });
  expect(a.roundTrip).toBeCloseTo(22, 3);
  expect(Math.abs(a.offset - 123456)).toBeCloseTo(9, 3);
  expect(Math.abs(a.offset - 123456)).toBeLessThan(a.roundTrip / 2);
});

test('counts lost packets', () => {
  const { b } = exchange({ loss: 0.1 });
  expect(b.report()!.lost).toBeGreaterThan(0.06);
  expect(b.report()!.lost).toBeLessThan(0.14);
});

test('notices when nothing arrives for a while', () => {
  expect(exchange().a.report()!.silence).toBeLessThan(20);
  const report = exchange({ pause: 200 }).a.report()!;
  expect(report.silence).toBeGreaterThan(190);
  expect(report.worst).toBeGreaterThan(190);
  expect(report.usual).toBeCloseTo(5, 3);
});

test('ignores what is not a packet', () => {
  const timing = new Timing();
  for (const junk of ['hello', new ArrayBuffer(8), new Float64Array([NaN, 1, 2, 3]).buffer, null]) timing.receive(junk, 5);
  expect(timing.arrivals).toEqual([]);
  expect(timing.report()).toBeNull();
});

test('accepts only complete reports from the other phone', () => {
  const report = exchange().a.report();
  expect(isReport(report)).toBe(true);
  expect(isReport({ ...report, usual: '5' })).toBe(false);
  expect(isReport({ ...report, worst: null })).toBe(false);
  expect(isReport(null)).toBe(false);
});

test('quantile', () => {
  expect(quantile([3, 1, 2], 0.5)).toBe(2);
  expect(quantile([1], 0.99)).toBe(1);
  expect(quantile([], 0.5)).toBeNaN();
});
