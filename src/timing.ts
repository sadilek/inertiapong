/** What a phone learned about the packets that came in. All times in ms. */
export interface Report {
  received: number;
  /** Share of the packets that never arrived, 0 to 1. */
  lost: number;
  /** Time in one direction: in the middle, for 99 of 100 packets, and the worst. */
  usual: number;
  most: number;
  worst: number;
  /** The longest time without any packet. */
  silence: number;
  /** The shortest way there and back. */
  roundTrip: number;
}

/** The value below which the given share of the numbers lies. */
export function quantile(numbers: readonly number[], share: number): number {
  const sorted = [...numbers].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.floor(share * sorted.length))] ?? NaN;
}

/** An exchange counts for this many ms, because no two clocks run equally fast. */
const MEMORY = 10_000;
/** Clocks that differ by this many ms more than an exchange allows have been stopped, e.g. in standby. */
const JUMP = 5;

/** The first numbers of every packet, see `SharedClock`. */
export const HEADER = 4;

/**
 * Compares the clocks of two phones.
 *
 * Every packet says when it was sent, and also when the last packet of the other
 * side was sent and how long ago that one arrived. That yields the time there and
 * back without comparing clocks. Of the quickest exchange, half is taken for each
 * direction. The clocks are then known to within that half, however uneven the
 * two directions are.
 */
export class SharedClock {
  /** The clock of the other phone minus ours. NaN until the first exchange. */
  offset = NaN;
  /** The quickest way there and back. */
  roundTrip = Infinity;
  private readonly memory: number;
  /** Exchanges that are, or may become, the quickest within the memory. The quickest comes first. */
  private recent: { at: number; offset: number; roundTrip: number }[] = [];
  private last: { sent: number; arrived: number } | null = null;
  private sent = 0;

  constructor(memory = MEMORY) {
    this.memory = memory;
  }

  /** What the next packet has to begin with. */
  header(now: number): [number: number, sent: number, echo: number, held: number] {
    const { last } = this;
    return [this.sent++, now, last ? last.sent : NaN, last ? now - last.arrived : NaN];
  }

  hear(sent: number, echo: number, held: number, now: number): void {
    this.last = { sent, arrived: now };
    const roundTrip = now - echo - held;
    if (!(roundTrip >= 0)) return;
    const offset = sent + roundTrip / 2 - now;
    if (Math.abs(offset - this.offset) > (roundTrip + this.roundTrip) / 2 + JUMP) this.recent = [];
    while (this.recent.length && this.recent.at(-1)!.roundTrip >= roundTrip) this.recent.pop();
    this.recent.push({ at: now, offset, roundTrip });
    while (this.recent[0].at < now - this.memory) this.recent.shift();
    ({ offset: this.offset, roundTrip: this.roundTrip } = this.recent[0]);
  }
}

/** Compares the clocks of two phones and measures how long packets take. */
export class Timing {
  /** Number of the packet, sent (their clock), arrived (our clock). */
  readonly arrivals: [number: number, sent: number, arrived: number][] = [];
  private readonly clock = new SharedClock(Infinity);

  /** The clock of the other phone minus ours. NaN until the first exchange. */
  get offset(): number {
    return this.clock.offset;
  }

  get roundTrip(): number {
    return this.clock.roundTrip;
  }

  /** The next packet to send. */
  packet(now: number): Float64Array<ArrayBuffer> {
    return new Float64Array(this.clock.header(now));
  }

  /** Takes a packet of the other phone. Anything else is ignored. */
  receive(data: unknown, now: number): void {
    if (!(data instanceof ArrayBuffer) || data.byteLength !== HEADER * 8) return;
    const [number, sent, echo, held] = new Float64Array(data);
    if (!Number.isFinite(number) || !Number.isFinite(sent)) return;
    this.arrivals.push([number, sent, now]);
    this.clock.hear(sent, echo, held, now);
  }

  /** How long the packets took, all of them or only the latest. */
  delays(latest = Infinity): number[] {
    // Clocks in browsers are coarse, so a very quick packet can seem to arrive before it was sent.
    return this.arrivals.slice(-latest).map(([, sent, arrived]) => Math.max(0, arrived - (sent - this.offset)));
  }

  report(): Report | null {
    const { arrivals, offset } = this;
    if (arrivals.length < 2 || Number.isNaN(offset)) return null;
    const numbers = arrivals.map(([number]) => number);
    const expected = Math.max(...numbers) - Math.min(...numbers) + 1;
    const delays = this.delays();
    const silences = arrivals.slice(1).map(([, , arrived], i) => arrived - arrivals[i][2]);
    return {
      received: arrivals.length,
      lost: Math.max(0, 1 - arrivals.length / expected),
      usual: quantile(delays, 0.5),
      most: quantile(delays, 0.99),
      worst: Math.max(...delays),
      silence: Math.max(...silences),
      roundTrip: this.roundTrip,
    };
  }
}

/** The other phone sends its report, but nothing that comes over the net is to be trusted. */
export function isReport(value: unknown): value is Report {
  const keys = ['received', 'lost', 'usual', 'most', 'worst', 'silence', 'roundTrip'];
  return typeof value === 'object' && value !== null && keys.every((key) => Number.isFinite((value as Record<string, unknown>)[key]));
}
