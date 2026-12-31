import { Follower } from './follow.ts';
import {
  FACE, H, BALL, MAX_SPEED, OPPONENT_Y, PADDLE, PLAYER_Y, SERVE_DELAY, W, WIN_SCORE,
  bounce, launch, reflect, serveAngle, servePlace, speedAfter,
  type GameEvent, type Side, type View,
} from './game.ts';
import { HEADER, SharedClock } from './timing.ts';

/** The first serve comes after this many ms. */
const START_DELAY = 2000;
/** After a pause, the ball waits for this many ms. */
const HOLD = 1000;
/** Whoever learns of a ball only this many ms after it left gets it anew. The slowest ball flies 2 s, the fastest 0.86 s. */
const LATE = 150;
/** If the other phone says nothing for this many ms, the ball waits. */
const SILENCE = 1000;
/** Time constant in ms with which the ball glides to where news puts it. */
const GLIDE = 40;
/** Number of values in a packet. */
const LENGTH = HEADER + 14;

/** A straight flight, reflected by the walls. The ball rests until `at`. */
interface Flight {
  /** In ms on our clock. */
  at: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
}

interface Turn {
  number: number;
  /** Who gets the ball. That phone alone decides what happens next. */
  to: Side;
  /** Null before the first game and after each one. */
  flight: Flight | null;
  /** The ball went past the paddle but is still on the court. */
  missed: boolean;
  hits: number;
  score: Record<Side, number>;
}

const other = (side: Side): Side => (side === 'player' ? 'opponent' : 'player');
/** Serves start at the net. */
const isServe = (flight: Flight) => flight.y === H / 2;
/** When the ball reaches a height, in ms. */
const reaches = ({ at, y, vy }: Flight, height: number) => at + ((height - y) / vy) * 1000;

function follow({ at, x, y, vx, vy }: Flight, now: number): { x: number; y: number; walls: number } {
  const seconds = Math.max(0, now - at) / 1000;
  return { ...reflect(x + vx * seconds), y: y + vy * seconds };
}

/**
 * Pong between two phones. Both see themselves at the bottom.
 *
 * The game is a row of turns, and only the phone that the ball flies to makes the
 * next one. So nobody waits for the network to hit the ball, and the two can never
 * disagree. A turn tells where the ball started and when, by both clocks, so the
 * delay does not slow the ball down: whoever learns of it a few ms late sees it a
 * bit further on. Every packet repeats the latest turn, so lost ones do not matter.
 *
 * No network, no DOM, no clock and no global randomness in here, so that tests can
 * let two of them play. All times are in ms on the clock of `performance.now()`.
 */
export class Match implements View {
  /** Ours. The ball moves only while both are ready. */
  ready = false;
  ball = { x: W / 2, y: H / 2 };
  readonly paddle: Record<Side, number> = { player: W / 2, opponent: W / 2 };

  private readonly random: () => number;
  private readonly clock = new SharedClock();
  private turn: Turn;
  private readonly place = { position: 0.5, velocity: 0 };
  private readonly theirs = { at: 0, position: 0.5, velocity: 0, ready: false };
  private readonly follower = new Follower();
  private heardAt = -Infinity;
  private lastNumber = -1;
  /** The time at which the ball was stopped, or null while it moves. */
  private stoppedAt: number | null = null;
  /** By how much the ball is drawn off its place, so that it does not jump. */
  private readonly off = { x: 0, y: 0 };
  private walls = 0;
  private at = 0;
  private events: GameEvent[] = [];

  /** @param begins one of the two phones has to be the first to get the ball */
  constructor(begins: boolean, random: () => number = Math.random) {
    this.random = random;
    this.turn = {
      number: 0, to: begins ? 'player' : 'opponent', flight: null, missed: false, hits: 0, score: { player: 0, opponent: 0 },
    };
    this.follower.delay = 0;
  }

  get score(): Record<Side, number> {
    return this.turn.score;
  }

  /** Changes with everything that happens to the ball, so the other phone should hear of it at once. */
  get number(): number {
    return this.turn.number;
  }

  get winner(): Side | null {
    const { player, opponent } = this.turn.score;
    return player >= WIN_SCORE ? 'player' : opponent >= WIN_SCORE ? 'opponent' : null;
  }

  get started(): boolean {
    return this.turn.number > 0;
  }

  /** Before a serve, the ball is not on the court yet. */
  get ballVisible(): boolean {
    const { flight } = this.turn;
    return !!flight && (!isServe(flight) || (this.stoppedAt ?? this.at) >= flight.at);
  }

  /** Why the ball does not move although we are ready. */
  waitsFor(now: number): 'player' | 'network' | null {
    if (now - this.heardAt >= SILENCE) return 'network';
    return this.theirs.ready ? null : 'player';
  }

  /** @param place of our paddle, 0 to 1. @param velocity in units of `place` per second */
  step(now: number, place: number, velocity: number): GameEvent[] {
    const before = { at: this.at, x: this.paddle.player };
    Object.assign(this.place, { position: place, velocity });
    this.paddle.player = toCourt(place);
    this.paddle.opponent = toCourt(this.follower.show(this.theirs, now));

    const ours = this.turn.to === 'player';
    if (!this.runs(now)) this.stoppedAt ??= now;
    else if (ours && !this.turn.flight) this.begin(now);
    else if (ours && this.stoppedAt !== null) this.goOn(now, this.stoppedAt);
    if (this.stoppedAt === null) {
      // Where the paddle was when the ball arrived, between this frame and the last one.
      this.decide(now, (at) => {
        const share = Math.min(1, Math.max(0, (at - before.at) / (now - before.at)));
        return before.x + (this.paddle.player - before.x) * share;
      });
    }

    this.glide(now - before.at);
    this.at = now;
    this.ball = this.see(now);
    const events = this.events;
    this.events = [];
    return events;
  }

  // ---------------------------------------------------------------- what we decide

  private next(change: Partial<Turn>): void {
    this.turn = { ...this.turn, ...change, number: this.turn.number + 1 };
    if (change.flight) this.walls = 0;
  }

  private begin(now: number): void {
    this.stoppedAt = null;
    this.next({ flight: this.serve(now + START_DELAY), missed: false, hits: 0, score: { player: 0, opponent: 0 } });
  }

  /** Whoever serves gets the ball: at the start one of the two, then the one who missed. */
  private serve(at: number): Flight {
    return { at, x: servePlace(this.random), y: H / 2, ...launch(1, serveAngle(this.random), speedAfter(0)) };
  }

  /** The ball continues where it was stopped. */
  private goOn(now: number, stoppedAt: number): void {
    const flight = this.turn.flight!;
    const { x, y, walls } = follow(flight, stoppedAt);
    const at = now + Math.max(HOLD, flight.at - stoppedAt);
    this.stoppedAt = null;
    this.next({ flight: { at, x, y, vx: walls % 2 ? -flight.vx : flight.vx, vy: flight.vy } });
  }

  private decide(now: number, paddleAt: (at: number) => number): void {
    const { to, flight, hits, score } = this.turn;
    if (to !== 'player' || !flight) return;
    if (!this.turn.missed) {
      const y = PLAYER_Y - FACE;
      const at = reaches(flight, y);
      if (now < at) return;
      const { x } = follow(flight, at);
      const angle = bounce(x, paddleAt(at));
      if (angle !== null) {
        this.next({ to: 'opponent', hits: hits + 1, flight: { at, x, y, ...launch(-1, angle, speedAfter(hits + 1)) } });
        this.events.push('paddle');
        return;
      }
      this.next({ missed: true });
    }
    if (now < reaches(flight, H + BALL)) return;
    const over = score.opponent + 1 >= WIN_SCORE;
    this.next({
      flight: over ? null : this.serve(now + SERVE_DELAY * 1000),
      missed: false,
      hits: 0,
      score: { ...score, opponent: score.opponent + 1 },
    });
    this.events.push(over ? 'over' : 'score');
    if (over) this.ready = false;
  }

  // ---------------------------------------------------------------- what there is to see

  private runs(now: number): boolean {
    return this.ready && this.waitsFor(now) === null;
  }

  private see(now: number): { x: number; y: number } {
    const { flight, to, missed } = this.turn;
    if (!flight) return { x: W / 2, y: H / 2 };
    let time = this.stoppedAt ?? now;
    // At the other paddle, the ball waits for the news of whether it was hit.
    if (to === 'opponent' && !missed) time = Math.min(time, reaches(flight, OPPONENT_Y + FACE));
    const { x, y, walls } = follow(flight, time);
    if (walls > this.walls) this.events.push('wall');
    this.walls = walls;
    return { x: x + this.off.x, y: y + this.off.y };
  }

  private glide(ms: number): void {
    const left = Math.exp(-Math.max(0, ms) / GLIDE);
    this.off.x *= left;
    this.off.y *= left;
  }

  // ---------------------------------------------------------------- the other phone

  /** What the other phone has to know, from our point of view and by our clock. */
  packet(now: number): Float64Array<ArrayBuffer> {
    const { number, to, flight, missed, hits, score } = this.turn;
    const { at, x, y, vx, vy } = flight ?? { at: NaN, x: NaN, y: NaN, vx: NaN, vy: NaN };
    return new Float64Array([
      ...this.clock.header(now),
      number, Number(to === 'player'), Number(missed), hits, score.player, score.opponent, at, x, y, vx, vy,
      this.place.position, this.place.velocity, Number(this.ready),
    ]);
  }

  /** Takes a packet of the other phone. Anything else is ignored. */
  receive(data: unknown, now: number): void {
    if (!(data instanceof ArrayBuffer) || data.byteLength !== LENGTH * 8) return;
    const [count, sent, echo, held, ...rest] = new Float64Array(data);
    if (!Number.isFinite(count) || !Number.isFinite(sent)) return;
    this.clock.hear(sent, echo, held, now);
    const { offset } = this.clock;
    // The network may deliver packets in another order.
    if (Number.isNaN(offset) || count <= this.lastNumber) return;
    const [position, velocity, ready] = rest.slice(-3);
    const turn = readTurn(rest, offset);
    if (!turn || !Number.isFinite(position) || !Number.isFinite(velocity)) return;
    this.lastNumber = count;
    this.heardAt = now;
    // Turned around, because the other one sits on the other side of the court.
    Object.assign(this.theirs, { at: sent - offset, position: 1 - position, velocity: -velocity });
    // Whoever has not heard yet that the game is over cannot be ready for the next one.
    this.theirs.ready = ready === 1 && (!!this.turn.flight || turn.number >= this.turn.number);
    if (turn.number > this.turn.number && this.turn.to === 'opponent') this.take(turn, now);
  }

  private take(turn: Turn, now: number): void {
    const before = this.see(now);
    const { hits, score } = this.turn;
    this.turn = turn;
    if (!turn.missed) this.walls = 0;
    const { flight } = turn;
    if (turn.score.player > score.player) {
      this.events.push(flight ? 'score' : 'over');
      if (!flight) this.ready = false;
    } else if (turn.hits > hits) this.events.push('paddle');

    const runs = this.runs(now);
    this.stoppedAt = runs ? null : now;
    if (flight && turn.to === 'player') {
      // Nobody has to return a ball that they could not see coming.
      if (!runs) this.stoppedAt = flight.at;
      else if (now - flight.at > LATE) this.next({ flight: { ...flight, at: now + Math.min(HOLD, now - flight.at) } });
    }

    Object.assign(this.off, { x: 0, y: 0 });
    if (!flight || isServe(flight)) return;
    const after = this.see(now);
    Object.assign(this.off, { x: before.x - after.x, y: before.y - after.y });
  }
}

const toCourt = (place: number) => PADDLE / 2 + Math.min(1, Math.max(0, place)) * (W - PADDLE);

/**
 * Reads a turn of the other phone and turns the court around.
 * @returns null if it makes no sense, because nothing that comes over the net is to be trusted
 */
function readTurn(values: number[], offset: number): Turn | null {
  const [number, theirs, missed, hits, own, other_, at, x, y, vx, vy] = values;
  if (![number, hits, own, other_].every((value) => Number.isInteger(value) && value >= 0)) return null;
  if (own > WIN_SCORE || other_ > WIN_SCORE) return null;
  const turn: Turn = {
    number,
    to: other(theirs === 1 ? 'player' : 'opponent'),
    flight: null,
    missed: missed === 1,
    hits,
    score: { player: other_, opponent: own },
  };
  if (Number.isNaN(at)) return turn;
  const flight = { at: at - offset, x: W - x, y: H - y, vx: -vx, vy: -vy };
  if (!Object.values(flight).every(Number.isFinite)) return null;
  if (flight.x < 0 || flight.x > W || flight.y < -BALL || flight.y > H + BALL) return null;
  if (Math.hypot(vx, vy) > MAX_SPEED + 1 || flight.vy * (turn.to === 'player' ? 1 : -1) <= 0) return null;
  return { ...turn, flight };
}
