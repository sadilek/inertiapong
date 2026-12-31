import { describe, expect, test } from 'vitest';
import { rng } from '../scripts/model.ts';
import { BALL, H, PADDLE, PLAYER_Y, START_SPEED, W, WIN_SCORE, type GameEvent } from '../src/game.ts';
import { Match } from '../src/match.ts';
import { quantile } from '../src/timing.ts';

interface Conditions {
  /** Delay in ms from the first phone to the second and back, plus random extra time. */
  there?: number;
  back?: number;
  jitter?: number;
  loss?: number;
  /** The clock of the second phone is ahead by so many ms, and runs faster by this share. */
  ahead?: number;
  drift?: number;
}

/** Where a player holds the paddle, 0 to 1. */
type Hand = (phone: Phone, now: number) => number;

const FRAME = 1000 / 60;
const toPlace = (x: number) => (x - PADDLE / 2) / (W - PADDLE);
/** Is always there in time, but does not hit with the middle of the paddle, so that the ball does not fly straight. */
const sure: Hand = ({ match, aim }) => toPlace(match.ball.x + (aim() - 0.5) * 80);
const asleep: Hand = ({ match }) => (match.ball.x < W / 2 ? 1 : 0);
class Phone {
  readonly match: Match;
  readonly events: GameEvent[] = [];
  readonly aim: () => number;
  hand: Hand = sure;
  place = 0.5;
  /** Extra time that the clock lost, e.g. in standby. */
  asleep = 0;
  away = false;
  private readonly clock: (now: number) => number;

  constructor(begins: boolean, seed: number, clock: (now: number) => number) {
    this.match = new Match(begins, rng(seed));
    this.clock = clock;
    const random = rng(seed + 100);
    let aim = 0.5;
    let number = -1;
    // Another aim for every ball.
    this.aim = () => {
      if (number !== this.match.number) aim = random();
      number = this.match.number;
      return aim;
    };
  }

  time = (now: number) => this.clock(now) - this.asleep;
}

/** Two phones and the network between them, in real time in ms. */
class World {
  readonly a: Phone;
  readonly b: Phone;
  now = 0;
  loss: number;
  /** Nothing gets through. */
  cut = false;
  onFrame = (_phone: Phone): void => {};
  private readonly conditions: Conditions;
  private readonly random = rng(11);
  private mail: { at: number; to: Phone; packet: ArrayBuffer }[] = [];
  private frames = 0;

  constructor(conditions: Conditions = {}) {
    this.conditions = conditions;
    const { ahead = 987654, drift = 0, loss = 0 } = conditions;
    this.loss = loss;
    this.a = new Phone(true, 1, (now) => now);
    this.b = new Phone(false, 2, (now) => now * (1 + drift) + ahead);
  }

  run(ms: number, until = () => false): void {
    const end = this.now + ms;
    while (this.now < end && !until()) {
      // The two displays do not refresh at the same moment.
      const first = this.frames++ % 2 === 0;
      this.now += first ? FRAME * 0.4 : FRAME * 0.6;
      this.deliver();
      this.frame(first ? this.a : this.b, first ? this.b : this.a);
    }
  }

  ready(): void {
    this.a.match.ready = this.b.match.ready = true;
  }

  private deliver(): void {
    const due = this.mail.filter(({ at }) => at <= this.now).sort((x, y) => x.at - y.at);
    this.mail = this.mail.filter(({ at }) => at > this.now);
    for (const { at, to, packet } of due) if (!to.away) to.match.receive(packet, to.time(at));
  }

  private frame(phone: Phone, partner: Phone): void {
    if (phone.away) return;
    const { there = 5, back = 5, jitter = 0 } = this.conditions;
    const before = phone.place;
    phone.place = Math.min(1, Math.max(0, phone.hand(phone, this.now)));
    phone.events.push(...phone.match.step(phone.time(this.now), phone.place, (phone.place - before) / (FRAME / 1000)));
    this.onFrame(phone);
    const packet = phone.match.packet(phone.time(this.now)).buffer;
    if (this.cut || this.random() < this.loss) return;
    const way = (phone === this.a ? there : back) - jitter * Math.log(1 - this.random());
    this.mail.push({ at: this.now + way, to: partner, packet });
  }
}

/** For every ball that came: the time in ms from when the phone showed it coming until it had to be hit. */
function timesToReact(world: World): (phone: Phone) => number[] {
  const times = new Map<Phone, number[]>([[world.a, []], [world.b, []]]);
  const since = new Map<Phone, { number: number; at: number }>();
  world.onFrame = (phone) => {
    const { ball, number } = phone.match;
    const last = since.get(phone);
    if (last?.number === number) return;
    // A new turn that begins at our paddle means that the last one came to us.
    if (last && ball.y > H * 0.9) times.get(phone)!.push(world.now - last.at);
    since.set(phone, { number, at: world.now });
  };
  return (phone) => times.get(phone)!;
}

const turned = ({ player, opponent }: { player: number; opponent: number }) => ({ player: opponent, opponent: player });
/** What is measured on real phones, and much worse. */
const WIFI = { there: 5.8, back: 4.4, jitter: 1.5, loss: 0.001 };
const BAD = { there: 45, back: 15, jitter: 20, loss: 0.2 };

describe.each([['good Wi-Fi', WIFI], ['bad Wi-Fi', BAD]])('%s', (name, conditions) => {
  test('both phones play the same game to the end', () => {
    const world = new World(conditions);
    const { a, b } = world;
    a.hand = (phone, now) => (phone.match.score.opponent < 5 ? asleep : sure)(phone, now);
    b.hand = (phone, now) => (a.match.score.opponent < 5 ? sure : asleep)(phone, now);
    world.ready();
    world.run(300_000, () => !!a.match.winner && !!b.match.winner);
    world.run(100);
    expect([a.match.winner, b.match.winner]).toEqual(['player', 'opponent']);
    expect(a.match.score).toEqual({ player: WIN_SCORE, opponent: 5 });
    expect(b.match.score).toEqual(turned(a.match.score));
    for (const { events } of [a, b]) {
      expect(events.filter((event) => event === 'over')).toHaveLength(1);
      expect(events.filter((event) => event === 'score')).toHaveLength(WIN_SCORE + 4);
    }
    // Both have to want the next game.
    expect([a.match.ready, b.match.ready]).toEqual([false, false]);
    b.match.ready = true;
    world.run(3000);
    expect(b.match.score.opponent).toBe(WIN_SCORE);
    a.match.ready = true;
    world.run(3000);
    expect(a.match.score).toEqual({ player: 0, opponent: 0 });
    expect(b.match.score).toEqual({ player: 0, opponent: 0 });
  });

  test('the ball is at the same place on both displays when it reaches a paddle', () => {
    const world = new World(conditions);
    const { a, b } = world;
    world.ready();
    const apart: number[] = [];
    const last = new Map<Phone, number>();
    world.onFrame = (phone) => {
      const partner = phone === a ? b : a;
      const { x, y } = phone.match.ball;
      const comes = y > (last.get(phone) ?? H);
      last.set(phone, y);
      // Only the last third of the way to us.
      if (!comes || y < H * 0.7) return;
      // The other one drew its frame a moment ago, so the ball was not so far yet.
      const theirs = partner.match.ball;
      apart.push(Math.abs(H - theirs.y - y), Math.abs(W - theirs.x - x) / 4);
    };
    world.run(60_000);
    expect(apart.length).toBeGreaterThan(1000);
    // At 1000 units per second and 10 ms between the frames. Uneven ways add half of their difference.
    expect(Math.max(...apart)).toBeLessThan(name === 'good Wi-Fi' ? 14 : 40);
  });

  test('both have the same time to react', () => {
    const world = new World(conditions);
    const times = timesToReact(world);
    world.ready();
    world.run(120_000);
    const usual = [world.a, world.b].map((phone) => quantile(times(phone), 0.5));
    expect(times(world.a).length).toBeGreaterThan(40);
    // The fastest straight ball takes 864 ms.
    expect(Math.min(...usual)).toBeGreaterThan(name === 'good Wi-Fi' ? 840 : 760);
    expect(Math.abs(usual[0] - usual[1])).toBeLessThan(name === 'good Wi-Fi' ? 12 : 45);
  });
});

test('a hit counts at once, no matter how slow the network is', () => {
  const world = new World({ there: 120, back: 120 });
  world.ready();
  world.run(60_000, () => world.a.events.includes('paddle'));
  expect(world.a.match.ball.y).toBeLessThan(PLAYER_Y);
  expect(world.b.events).not.toContain('paddle');
  world.run(200);
  expect(world.b.events).toContain('paddle');
});

test('the ball does not jump when the news of a hit arrives', () => {
  const world = new World(WIFI);
  const last = new Map<Phone, { x: number; y: number; hits: number }>();
  let widest = 0;
  world.onFrame = (phone) => {
    const { x, y } = phone.match.ball;
    const before = last.get(phone);
    if (before && phone.match.ballVisible && before.hits) widest = Math.max(widest, Math.hypot(x - before.x, y - before.y));
    last.set(phone, { x, y, hits: Number(phone.match.ballVisible) });
  };
  world.ready();
  world.run(60_000);
  // In a frame, the fastest ball moves 16.7. What it has lost while waiting, it makes up for within a few frames.
  expect(widest).toBeGreaterThan(16);
  expect(widest).toBeLessThan(30);
});

test('the ball waits while the connection is interrupted, and nobody loses a point', () => {
  const world = new World(WIFI);
  const { a, b } = world;
  world.ready();
  for (let i = 0; i < 12; i++) {
    world.run(4000 + i * 137);
    world.cut = true;
    world.run(1500 + i * 200);
    expect(a.match.waitsFor(a.time(world.now))).toBe('network');
    world.cut = false;
    world.run(300);
    expect(a.match.waitsFor(a.time(world.now))).toBeNull();
  }
  world.run(5000);
  expect(a.match.score).toEqual({ player: 0, opponent: 0 });
  expect(b.match.score).toEqual({ player: 0, opponent: 0 });
  expect(a.events.filter((event) => event === 'paddle').length).toBeGreaterThan(25);
});

test('short interruptions cost nobody the time to react', () => {
  const world = new World(WIFI);
  const { a, b } = world;
  const times = timesToReact(world);
  world.ready();
  for (let i = 0; i < 80; i++) {
    world.run(700 + ((i * 317) % 900));
    world.cut = true;
    world.run(400);
    world.cut = false;
  }
  // The fastest straight ball takes 864 ms, and at most 150 may be lost, plus a frame or two.
  expect(Math.min(...times(a), ...times(b))).toBeGreaterThan(680);
  expect(a.match.score).toEqual({ player: 0, opponent: 0 });
  expect(b.match.score).toEqual({ player: 0, opponent: 0 });
});

describe.each(['a', 'b'] as const)('phone %s takes a break', (who) => {
  test('the ball waits for both and then goes on from the same place', () => {
    const world = new World(WIFI);
    const { a, b } = world;
    const phone = world[who];
    world.ready();
    for (let i = 0; i < 10; i++) {
      world.run(3100 + i * 211);
      phone.match.ready = false;
      world.run(100);
      const before = [a, b].map(({ match }) => ({ ...match.ball }));
      world.run(5000);
      [a, b].forEach(({ match }, j) => expect(match.ball).toEqual({ x: expect.closeTo(before[j].x, 0), y: expect.closeTo(before[j].y, 0) }));
      expect(world[who === 'a' ? 'b' : 'a'].match.waitsFor(world[who === 'a' ? 'b' : 'a'].time(world.now))).toBe('player');
      phone.match.ready = true;
      world.run(800);
      [a, b].forEach(({ match }, j) => expect(Math.abs(match.ball.y - before[j].y)).toBeLessThan(60));
    }
    world.run(5000);
    expect(a.match.score).toEqual({ player: 0, opponent: 0 });
    expect(b.match.score).toEqual({ player: 0, opponent: 0 });
  });
});

test('after standby, in which its clock may stop, a phone goes on', () => {
  const world = new World(WIFI);
  const { a, b } = world;
  world.ready();
  world.run(6000);
  b.match.ready = false;
  world.run(100);
  b.away = true;
  world.run(8000);
  b.asleep = 7000;
  b.away = false;
  world.run(500);
  b.match.ready = true;
  world.run(20_000);
  expect(a.match.score).toEqual({ player: 0, opponent: 0 });
  expect(b.match.score).toEqual({ player: 0, opponent: 0 });
  expect(Math.abs(H - b.match.ball.y - a.match.ball.y)).toBeLessThan(20);
});

test('clocks that run at different speeds stay together', () => {
  const world = new World({ ...WIFI, drift: 2e-4 });
  world.ready();
  world.run(600_000);
  const { a, b } = world;
  // 0.2 per mille would add up to 120 ms.
  world.run(3000, () => a.match.ball.y > H * 0.5 && a.match.ball.y < H * 0.6);
  expect(Math.abs(H - b.match.ball.y - a.match.ball.y)).toBeLessThan(14);
});

test('the other paddle is where the other player holds it', () => {
  const world = new World(WIFI);
  const { a, b } = world;
  a.hand = (_, now) => 0.5 + 0.4 * Math.sin(now / 250);
  let worst = 0;
  world.run(500);
  world.onFrame = (phone) => {
    if (phone === b) worst = Math.max(worst, Math.abs(W - b.match.paddle.opponent - a.match.paddle.player));
  };
  world.run(5000);
  // It moves at up to 800 units per second, and the last frame of the other one was 10 ms ago.
  expect(worst).toBeLessThan(20);
});

test('ignores packets that make no sense', () => {
  const world = new World();
  const { a, b } = world;
  world.ready();
  world.run(4000);
  const good = [...a.match.packet(world.now)];
  const spoil = (change: Record<number, number>) => {
    const numbers = [...good];
    numbers[0] += 1e6;
    numbers[4] += 1;
    for (const [index, value] of Object.entries(change)) numbers[Number(index)] = value;
    return new Float64Array(numbers).buffer;
  };
  const before = b.match.number;
  const junk = [
    'hello', null, new ArrayBuffer(8), new ArrayBuffer(good.length * 8 + 8),
    spoil({ 1: NaN }), spoil({ 4: 1.5 }), spoil({ 7: -1 }), spoil({ 8: 12 }), spoil({ 9: NaN }), spoil({ 10: Infinity }),
    spoil({ 11: -5000 }), spoil({ 13: 1e9 }), spoil({ 14: 0 }), spoil({ 15: NaN }), spoil({ 16: Infinity }),
  ];
  for (const packet of junk) b.match.receive(packet, b.time(world.now));
  expect(b.match.number).toBe(before);
  world.run(20_000);
  expect(b.match.score).toEqual({ player: 0, opponent: 0 });
  expect(b.events.filter((event) => event === 'paddle').length).toBeGreaterThan(8);
});

test('the first serve leaves both enough time and is as slow as against the computer', () => {
  const world = new World(WIFI);
  world.ready();
  world.run(1500);
  expect(world.a.match.ballVisible).toBe(false);
  world.run(1000);
  expect(world.a.match.ballVisible).toBe(true);
  expect(world.b.match.ballVisible).toBe(true);
  const from = { ...world.a.match.ball };
  world.run(300);
  const { x, y } = world.a.match.ball;
  expect(Math.hypot(x - from.x, y - from.y)).toBeCloseTo(START_SPEED * 0.3, -1);
  expect(x).toBeGreaterThan(BALL / 2);
});
