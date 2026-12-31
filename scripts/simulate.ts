/**
 * Answers "is the phone's motion sensor good enough?" without a phone.
 * Run: npm run simulate
 *
 * A simulated hand moves a simulated phone. The phone's sensor has the errors of
 * a cheap one, is read 60 times a second and rounded as Chrome does it. The camera
 * delivers 30 poses a second, 50 to 110 ms late. The real control code turns that
 * into a paddle position.
 *
 * Part 1 moves the phone sideways and compares each stroke with the paddle.
 * Part 2 compares the paddle on the display with the hand at the same moment.
 * Part 3 plays real games: the simulated player watches ball and paddle, reacts
 * late and aims imprecisely. "ideal" replaces the sensor by the truth, so the
 * difference between the rows is what the sensor costs.
 */
import type { Control } from '../src/control.ts';
import { DELAY, Follower } from '../src/follow.ts';
import { Game, PADDLE, PLAYER_Y, W } from '../src/game.ts';
import { Room } from '../src/room.ts';
import { Slide } from '../src/slide.ts';
import { Tilt } from '../src/tilt.ts';
import { Camera, DEG, HAND, Phone, SHAKY, Sensor, TABLE, gauss, rng, type Holding, type Random } from './model.ts';

/** Way of the paddle on the court. */
const TRAVEL = W - PADDLE;
/** The same in m on the display of a large phone. */
const RANGE = 0.055;
const REACH = 15 * DEG;

type Kind = 'tilt' | 'slide' | 'camera';

/** Pictures per second and the time from the end of our drawing code to the light of the display, in s. */
const DISPLAY: Record<Kind, { rate: number; delay: number }> = {
  tilt: { rate: 60, delay: 0.02 },
  slide: { rate: 60, delay: 0.02 },
  // During an AR session, Chrome draws the page at the pace of the camera.
  camera: { rate: 30, delay: 0.055 },
};

class Setup {
  readonly phone: Phone;
  readonly control: Control;
  readonly follower = new Follower();
  private readonly sensor: Sensor;
  private readonly camera: Camera;

  constructor(kind: Kind, r: Random, holding: Holding, range: number) {
    this.phone = new Phone(r, holding);
    this.sensor = new Sensor(r);
    this.camera = new Camera(r);
    this.control = kind === 'tilt' ? new Tilt(REACH) : kind === 'slide' ? new Slide(range) : new Room(range);
    if (kind === 'camera') this.follower.delay = DELAY + 1000 * (DISPLAY.camera.delay - DISPLAY.slide.delay);
  }

  feed(until: number): void {
    // In small steps, so that samples and poses arrive in the right order.
    for (let t = Math.max(0, this.now); t < until; t += 0.004) this.deliver(t);
    this.deliver(until);
    this.now = until;
  }

  private now = 0;

  private deliver(t: number): void {
    this.sensor.feed(this.phone, this.control, t);
    if (this.control instanceof Room) this.camera.feed(this.phone, (pose) => (this.control as Room).see(pose), t);
  }
}

const quantile = (values: number[], q: number) => [...values].sort((a, b) => a - b)[Math.floor(q * (values.length - 1))];

// ---------------------------------------------------------------- part 1

/** So wide that the edges do not interfere. */
const WIDE = 10;

function strokes(kind: 'slide' | 'camera', holding: Holding, way: number, duration: number) {
  const errors: number[] = [];
  let slip = 0;
  for (let seed = 1; seed <= 30; seed++) {
    const setup = new Setup(kind, rng(seed), holding, WIDE);
    const { phone, control } = setup;
    const paddle = () => (control.position - 0.5) * WIDE;
    let t = 3;
    setup.feed(t);
    const start = { t, paddle: paddle() };
    for (let i = 0; i < 12; i++) {
      const before = paddle();
      const from = t;
      phone.push.strokes.push({ start: t, duration, by: way * (i % 2 ? -1 : 1) });
      t += duration + 0.4;
      setup.feed(t);
      errors.push(Math.abs(paddle() - before - phone.slid(from, t)) * 1000);
    }
    slip += Math.abs(paddle() - start.paddle - phone.slid(start.t, t)) * 1000;
  }
  console.log(
    `${kind.padEnd(6)} ${holding.name.padEnd(15)} ${(way * 100).toFixed(0).padStart(2)} cm in ${duration.toFixed(1)} s   ` +
      `off by ${quantile(errors, 0.5).toFixed(1).padStart(5)} mm, worst 5 % ${quantile(errors, 0.95).toFixed(1).padStart(5)} mm, ` +
      `after twelve strokes ${(slip / 30).toFixed(1).padStart(5)} mm`,
  );
}

// ---------------------------------------------------------------- part 2

/** Compares the paddle on the display with where it should be at that very moment, in mm or degrees. */
function smoothness(kind: Kind, holding: Holding) {
  let squares = 0;
  let count = 0;
  const jitter: number[] = [];
  const { rate, delay } = DISPLAY[kind];
  const tilting = kind === 'tilt';
  for (let seed = 1; seed <= 20; seed++) {
    const r = rng(seed);
    const setup = new Setup(kind, r, holding, RANGE);
    const { phone, control, follower } = setup;
    const motion = tilting ? phone.tilt : phone.push;
    const unit = tilting ? 2 * REACH : RANGE;
    for (let t = 3; t < 43; t += 2) {
      const by = (r() - 0.5) * 0.8 * unit - motion.at(t);
      // Every stroke starts where it should, so that no edge is in the way.
      if (control instanceof Slide || control instanceof Room) control.take(0.5 + motion.at(t) / unit);
      setup.feed(t);
      motion.strokes.push({ start: t, duration: 0.2 + (0.35 * Math.abs(by)) / unit, by });
      const rest: number[] = [];
      let start = NaN;
      for (let now = t; now < t + 2; now += 1 / rate) {
        setup.feed(now);
        const shown = follower.show(control, now * 1000) * RANGE * 1000;
        if (Number.isNaN(start)) start = shown;
        const should = tilting ? ((phone.tilt.at(now + delay) - phone.tilt.at(t)) / unit) * RANGE : phone.slid(t, now + delay);
        const off = shown - start - should * 1000;
        if (now < t + 0.6) {
          squares += off ** 2;
          count++;
        } else if (now > t + 0.9) rest.push(off);
      }
      jitter.push(Math.max(...rest.map((x, i) => Math.abs(x - rest[Math.max(0, i - Math.round(rate / 10))]))));
    }
  }
  console.log(
    `${kind.padEnd(6)} ${holding.name.padEnd(15)} off by ${Math.sqrt(squares / count).toFixed(1).padStart(4)} mm while moving, ` +
      `twitches by ${quantile(jitter, 0.5).toFixed(1)} mm at rest`,
  );
}

// ---------------------------------------------------------------- part 3

/** Plays until `seconds` are over and counts how many balls the player reaches. */
function play(kind: Kind, holding: Holding, ideal: boolean, seconds: number, seed: number) {
  const r = rng(seed);
  const setup = new Setup(kind, r, holding, RANGE);
  const { phone, control, follower } = setup;
  const { rate, delay } = DISPLAY[kind];
  const tilting = kind === 'tilt';
  const motion = tilting ? phone.tilt : phone.push;
  /** Way of the hand that moves the paddle once across the court to the right. */
  const unit = tilting ? 2 * REACH : RANGE;
  let game = new Game(rng(seed + 1000));
  const seen: number[] = [];
  let hits = 0;
  let missed = 0;
  let won = 0;
  let games = 0;
  let busyUntil = 0;
  let incomingSince = NaN;
  let aim = 0;
  /** The truth, limited at the edges just as the real control is. */
  let place = 0.5;
  let last = 1;

  for (let t = 1; t < seconds; t += 1 / rate) {
    setup.feed(t);
    if (tilting) place = 0.5 + motion.at(t) / unit;
    else place = Math.min(1, Math.max(0, place + phone.slid(last, t) / unit));
    last = t;
    const shown = ideal ? Math.min(1, Math.max(0, place)) : follower.show(control, t * 1000);
    const paddle = PADDLE / 2 + shown * TRAVEL;
    seen.push(paddle);

    const incoming = game.ball.vy > 0;
    const lostBefore = game.score.opponent;
    if (game.step(1 / rate, paddle).includes('paddle') && incoming) hits++;
    if (game.score.opponent > lostBefore) missed++;
    if (game.winner) {
      games++;
      if (game.winner === 'player') won++;
      game = new Game(rng(seed * 77 + games));
    }

    // The player: notices a new ball after 0.25 s, sees the paddle 0.1 s late,
    // corrects after each stroke, and every stroke is a few per cent off.
    if (game.ball.vy <= 0) {
      incomingSince = NaN;
      continue;
    }
    if (Number.isNaN(incomingSince)) {
      incomingSince = t;
      aim = gauss(r) * 18;
    }
    if (t < incomingSince + 0.25 || t < busyUntil) continue;
    const target = Math.min(W - PADDLE / 2, Math.max(PADDLE / 2, game.arrival(PLAYER_Y) + aim));
    const off = target - seen[Math.max(0, seen.length - 1 - Math.round((0.1 + delay) * rate))];
    if (Math.abs(off) < 14) continue;
    const way = (off / TRAVEL) * unit * (1 + 0.07 * gauss(r));
    const left = (PLAYER_Y - game.ball.y) / game.ball.vy;
    const leisure = 0.9 + r() ** 2; // up to twice as slow as possible, if the ball leaves the time
    const duration = Math.max(0.16, Math.min((0.2 + 0.35 * Math.abs(off / TRAVEL)) * leisure, left * 0.8));
    motion.strokes.push({ start: t, duration, by: way });
    busyUntil = t + duration + 0.12 + delay + 0.03;
  }
  return { hits, missed, won, games };
}

function duel(kind: Kind, holding: Holding, ideal: boolean) {
  const sum = { hits: 0, missed: 0, won: 0, games: 0 };
  for (let seed = 1; seed <= 16; seed++) {
    const e = play(kind, holding, ideal, 300, seed);
    sum.hits += e.hits;
    sum.missed += e.missed;
    sum.won += e.won;
    sum.games += e.games;
  }
  console.log(
    `${kind.padEnd(6)} ${holding.name.padEnd(15)} ${ideal ? 'ideal ' : 'sensor'}  ` +
      `reaches ${((100 * sum.hits) / Math.max(1, sum.hits + sum.missed)).toFixed(1).padStart(5)} %   wins ${sum.won} of ${sum.games}`,
  );
}

console.log('Part 1: does the paddle go as far as the phone?\n');
for (const [kind, holding] of [['slide', TABLE], ['slide', HAND], ['slide', SHAKY], ['camera', HAND], ['camera', SHAKY]] as const) {
  for (const [way, duration] of [[0.02, 0.2], [0.04, 0.3], [0.04, 0.6], [0.04, 1.2], [0.04, 2.5]] as const) strokes(kind, holding, way, duration);
}
console.log('\nPart 2: the same on the display, at every moment\n');
for (const kind of ['tilt', 'slide', 'camera'] as const) for (const holding of [HAND, SHAKY]) smoothness(kind, holding);
console.log('\nPart 3: games\n');
for (const kind of ['tilt', 'slide', 'camera'] as const) {
  for (const holding of [HAND, SHAKY]) duel(kind, holding, true);
  for (const holding of kind === 'slide' ? [TABLE, HAND, SHAKY] : [HAND, SHAKY]) duel(kind, holding, false);
}
