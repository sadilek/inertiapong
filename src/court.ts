import { BALL, H, OPPONENT_Y, PADDLE, PLAYER_Y, THICK, W, type View } from './game.ts';

/** Score digits as on the arcade cabinet: 3 x 5 blocks. */
const DIGITS = [
  '111101101101111', '010010010010010', '111001111100111', '111001111001111', '101101111001001',
  '111100111001111', '111100111101111', '111001001001001', '111101111101111', '111101111001111',
];
const CELL = 16;
const LINE = 6;
/** Distance of the scores from the net. */
const SCORE_GAP = 56;

/** Draws the court in 600 x 960 units, scaled to the canvas. */
export class Court {
  private readonly canvas: HTMLCanvasElement;
  private readonly context: CanvasRenderingContext2D;

  /** @param onResize is called when the court got its size, or a new one */
  constructor(canvas: HTMLCanvasElement, onResize: (court: Court) => void) {
    this.canvas = canvas;
    // `desynchronized` lets Chrome skip a compositor step where the system supports it.
    this.context = canvas.getContext('2d', { alpha: false, desynchronized: true })!;
    new ResizeObserver(() => {
      this.resize();
      onResize(this);
    }).observe(canvas);
    this.resize();
  }

  /** Way of a paddle from one edge to the other, in CSS pixels. */
  get travel(): number {
    return (this.canvas.clientWidth * (W - PADDLE)) / (W + 2 * LINE);
  }

  /** Distance of the player's paddle from the upper edge of the page, in CSS pixels. */
  get paddleTop(): number {
    const { top, height } = this.canvas.getBoundingClientRect();
    return top + (height * PLAYER_Y) / H;
  }

  private resize(): void {
    const scale = window.devicePixelRatio || 1;
    this.canvas.width = Math.round(this.canvas.clientWidth * scale);
    this.canvas.height = Math.round(this.canvas.clientHeight * scale);
  }

  draw(view: View, options: { ball: boolean; score: boolean }): void {
    const c = this.context;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.fillStyle = '#000';
    c.fillRect(0, 0, this.canvas.width, this.canvas.height);
    c.setTransform(this.canvas.width / (W + 2 * LINE), 0, 0, this.canvas.height / H, 0, 0);
    c.translate(LINE, 0);

    // The ball crosses the scores, so they are darker than everything that moves.
    if (options.score) {
      c.fillStyle = '#777';
      this.number(view.score.opponent, H / 2 - SCORE_GAP - 5 * CELL);
      this.number(view.score.player, H / 2 + SCORE_GAP);
    }
    c.fillStyle = '#fff';
    c.fillRect(-LINE, 0, LINE, H);
    c.fillRect(W, 0, LINE, H);
    for (let x = 7; x < W; x += 30.4) c.fillRect(x, H / 2 - 2, 15, 4);

    this.paddle(view.paddle.opponent, OPPONENT_Y);
    this.paddle(view.paddle.player, PLAYER_Y);
    if (options.ball) c.fillRect(view.ball.x - BALL / 2, view.ball.y - BALL / 2, BALL, BALL);
  }

  private paddle(x: number, y: number): void {
    this.context.fillRect(x - PADDLE / 2, y - THICK / 2, PADDLE, THICK);
  }

  private number(value: number, top: number): void {
    const digits = String(value);
    let left = (W - (digits.length * 4 * CELL - CELL)) / 2;
    for (const digit of digits) {
      [...DIGITS[Number(digit)]].forEach((on, i) => {
        // The extra half unit closes the hairlines between neighbouring blocks.
        if (on === '1') this.context.fillRect(left + (i % 3) * CELL, top + Math.floor(i / 3) * CELL, CELL + 0.5, CELL + 0.5);
      });
      left += 4 * CELL;
    }
  }
}
