/**
 * Pong rules on an upright court: the computer plays at the top, the player at
 * the bottom. No DOM, no clock, no global randomness, so tests can simulate it.
 */

export const W = 600;
export const H = 960;
export const BALL = 14;
/** Length and thickness of the paddles. */
export const PADDLE = 104;
export const THICK = 14;
export const PLAYER_Y = H - 40;
export const CPU_Y = 40;
export const WIN_SCORE = 11;

export const START_SPEED = 420;
export const MAX_SPEED = 1000;
/** Seconds the ball needs from one paddle to the other when it is fastest and flies straight. */
export const SHORTEST_FLIGHT = (PLAYER_Y - CPU_Y - THICK - BALL) / MAX_SPEED;
/** Every paddle hit makes the ball this much faster. The next serve is slow again. */
const SPEED_UP = 1.06;
const MAX_ANGLE = (50 * Math.PI) / 180;
const SERVE_DELAY = 1;
/** Centre distance at which ball and paddle still touch. */
const REACH = (PADDLE + BALL) / 2;

const CPU_SPEED = 350;
const CPU_REACTION = 0.22;

export type Side = 'player' | 'cpu';
export type GameEvent = 'wall' | 'paddle' | 'score' | 'over';

const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));
export const clampPaddle = (x: number): number => clamp(x, PADDLE / 2, W - PADDLE / 2);

export class Game {
  score: Record<Side, number> = { player: 0, cpu: 0 };
  ball = { x: W / 2, y: H / 2, vx: 0, vy: 0 };
  /** Paddle centres. */
  paddle: Record<Side, number> = { player: W / 2, cpu: W / 2 };
  /** Hits in the current rally. */
  hits = 0;
  /** Seconds until the ball is served, 0 while it is in play. */
  serveIn = SERVE_DELAY;
  winner: Side | null = null;

  private readonly random: () => number;
  private serveTo: Side = 'player';
  private cpuTarget = W / 2;
  private cpuWait = 0;
  private hold = 0;

  constructor(random: () => number = Math.random) {
    this.random = random;
  }

  get speed(): number {
    return Math.min(MAX_SPEED, START_SPEED * SPEED_UP ** this.hits);
  }

  /** Gives the player a moment before the ball moves on, e.g. after a pause. */
  holdBall(seconds: number): void {
    this.hold = seconds;
  }

  /**
   * @param dt seconds since the last call
   * @param playerX centre of the player's paddle
   */
  step(dt: number, playerX: number): GameEvent[] {
    const events: GameEvent[] = [];
    this.paddle.player = clampPaddle(playerX);
    if (this.winner) return events;
    if (this.hold > 0) {
      this.hold -= dt;
      return events;
    }
    // Small substeps keep bounces accurate when a frame takes long.
    const n = Math.max(1, Math.ceil(dt / 0.004));
    for (let i = 0; i < n && !this.winner; i++) this.substep(dt / n, events);
    return events;
  }

  /** Where the ball will cross the line `y`, walls included. */
  arrival(y: number): number {
    const b = this.ball;
    const span = W - BALL;
    let x = (b.x - BALL / 2 + (b.vx * (y - b.y)) / b.vy) % (2 * span);
    if (x < 0) x += 2 * span;
    return (x > span ? 2 * span - x : x) + BALL / 2;
  }

  private substep(dt: number, events: GameEvent[]): void {
    this.moveCpu(dt);
    if (this.serveIn > 0) {
      this.serveIn -= dt;
      if (this.serveIn <= 0) this.serve();
      return;
    }

    const b = this.ball;
    const oldY = b.y;
    b.x += b.vx * dt;
    b.y += b.vy * dt;

    const lo = BALL / 2;
    const hi = W - BALL / 2;
    if ((b.x < lo && b.vx < 0) || (b.x > hi && b.vx > 0)) {
      b.x = b.x < lo ? 2 * lo - b.x : 2 * hi - b.x;
      b.vx = -b.vx;
      events.push('wall');
    }

    const face = (THICK + BALL) / 2;
    if (b.vy > 0 && oldY <= PLAYER_Y - face && b.y > PLAYER_Y - face) this.tryHit('player', events);
    else if (b.vy < 0 && oldY >= CPU_Y + face && b.y < CPU_Y + face) this.tryHit('cpu', events);

    if (b.y < -BALL) this.point('player', events);
    else if (b.y > H + BALL) this.point('cpu', events);
  }

  private tryHit(side: Side, events: GameEvent[]): void {
    const offset = (this.ball.x - this.paddle[side]) / REACH;
    if (Math.abs(offset) > 1) return;
    this.hits++;
    this.launch(side === 'player' ? -1 : 1, offset * MAX_ANGLE);
    events.push('paddle');
    if (side === 'player') this.planCpu();
    else this.cpuTarget = W / 2;
  }

  private launch(direction: 1 | -1, angle: number): void {
    this.ball.vy = direction * this.speed * Math.cos(angle);
    this.ball.vx = this.speed * Math.sin(angle);
  }

  private serve(): void {
    this.serveIn = 0;
    this.hits = 0;
    this.launch(this.serveTo === 'player' ? 1 : -1, (this.random() - 0.5) * 1.0);
    if (this.serveTo === 'cpu') this.planCpu();
  }

  private point(side: Side, events: GameEvent[]): void {
    this.score[side]++;
    this.serveTo = side === 'player' ? 'cpu' : 'player';
    this.ball = { x: W * (0.25 + 0.5 * this.random()), y: H / 2, vx: 0, vy: 0 };
    this.serveIn = SERVE_DELAY;
    this.hits = 0;
    this.cpuTarget = W / 2;
    if (this.score[side] >= WIN_SCORE) {
      this.winner = side;
      events.push('over');
    } else events.push('score');
  }

  /**
   * The computer decides once per incoming ball where to go. It knows where the
   * ball will arrive but misjudges it, and more so the faster the ball is.
   */
  private planCpu(): void {
    const haste = (this.speed - START_SPEED) / (MAX_SPEED - START_SPEED);
    const gauss = this.random() + this.random() + this.random() + this.random() - 2; // sd 0.58
    const misjudged = gauss * (14 + 100 * haste);
    // Not hitting with the middle of the paddle sends the ball back at an angle.
    const aim = (this.random() - 0.5) * 60;
    this.cpuTarget = this.arrival(CPU_Y) + aim + misjudged;
    this.cpuWait = CPU_REACTION;
  }

  private moveCpu(dt: number): void {
    if (this.cpuWait > 0) {
      this.cpuWait -= dt;
      return;
    }
    const max = CPU_SPEED * dt * (this.ball.vy < 0 ? 1 : 0.5);
    const x = this.paddle.cpu;
    this.paddle.cpu = clampPaddle(x + clamp(this.cpuTarget - x, -max, max));
  }
}
