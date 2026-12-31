/** The page that connects two phones and measures how well that works. */
import './style.css';
import './connect.css';
import { keepAwake } from './awake.ts';
import { SHORTEST_FLIGHT } from './game.ts';
import { language, t, translate } from './i18n.ts';
import { Lobby } from './lobby.ts';
import { isLocal, kindsOfAddress, type Phone } from './nearby.ts';
import { recall, remember } from './session.ts';
import { shareFile } from './share.ts';
import { Timing, isReport, quantile, type Report } from './timing.ts';

/** Length of a test in ms, long enough for the hiccups that Wi-Fi has now and then. */
const LENGTH = 30_000;
/** As often as the game sends, once for every measurement of the motion sensor. */
const PACE = 1000 / 60;
/** After its test, a phone waits this many ms for the numbers of the other one. */
const PATIENCE = 3000;
/** Browsers show the time only this exactly, in ms. */
const CLOCK_STEP = 1;
/** The square lights up once every second, for this many ms. */
const FLASH = 150;

const $ = <T extends Element = HTMLElement>(selector: string) => document.querySelector<T>(selector)!;

let trial: Trial | undefined;
/** All tests of this visit, for sharing. */
const trials = recall<unknown[]>('trials', () => []);

const number = (value: number, digits = 0) =>
  new Intl.NumberFormat(language, { maximumFractionDigits: digits, minimumFractionDigits: digits }).format(value);
const milliseconds = (value: number) => t.ms(number(value, value < 10 ? 1 : 0));

function setState(next: string): void {
  document.body.dataset.state = next;
  // Tells screen readers what is new.
  $(`[data-for="${next}"] .title`).focus();
}

const lobby = new Lobby({
  purpose: 'test',
  title: t.connectTitle,
  searching: t.searching,
  asked: t.asked,
  show: setState,
  together: (partner) => {
    trial = new Trial(partner);
    setState('together');
  },
  apart: () => {
    trial?.end();
    trial = undefined;
  },
  fail: (message) => {
    $('#error-text').textContent = message;
    setState('error');
  },
  renew: () => location.reload(),
});
lobby.onReport = (phone, report) => {
  if (isReport(report)) trial?.compare(phone, report);
};

// ---------------------------------------------------------------- measuring

class Trial {
  private readonly phone: Phone;
  private readonly timing = new Timing();
  private readonly start = performance.now();
  private readonly timers: ReturnType<typeof setInterval>[];
  private frame = 0;
  private over = false;
  private ours: Report | null | undefined;
  private theirs: (Report & { seen?: unknown }) | undefined;
  private kinds = { ours: 'unknown', theirs: 'unknown' };

  constructor(phone: Phone) {
    this.phone = phone;
    void keepAwake();
    phone.fast.onmessage = ({ data }) => this.timing.receive(data, performance.now());
    this.timers = [setInterval(() => this.send(), PACE), setInterval(() => this.showDelay(), 500)];
    this.showDelay();
    this.frame = requestAnimationFrame(() => this.draw());
  }

  /** The numbers of the other phone are about our packets. */
  compare(phone: Phone, theirs: Report): void {
    if (phone.id !== this.phone.id) return;
    this.theirs = theirs;
    if (this.ours !== undefined) this.finish();
  }

  end(): void {
    this.timers.forEach(clearInterval);
    cancelAnimationFrame(this.frame);
    this.phone.fast.onmessage = null;
  }

  private send(): void {
    const { fast } = this.phone;
    const now = performance.now();
    // Goes on after the end, so that the other phone does not take the end for a hiccup.
    if (fast.readyState === 'open' && fast.bufferedAmount < 4096) fast.send(this.timing.packet(now));
    if (!this.over && now - this.start >= LENGTH) void this.conclude();
    else if (this.ours !== undefined && now - this.start >= LENGTH + PATIENCE) this.finish();
  }

  private async conclude(): Promise<void> {
    this.over = true;
    const report = this.timing.report();
    this.kinds = await kindsOfAddress(this.phone.connection).catch(() => this.kinds);
    this.ours = report;
    if (this.ours) lobby.report(this.phone.id, { ...this.ours, seen: this.kinds.theirs });
    if (this.theirs) this.finish();
  }

  private draw(): void {
    this.frame = requestAnimationFrame(() => this.draw());
    const now = performance.now();
    $('#seconds').textContent = t.secondsLeft(Math.max(0, Math.ceil((LENGTH - (now - this.start)) / 1000)));
    // Both go by the clock of the phone whose id comes first.
    const { offset } = this.timing;
    const shared = lobby.id < this.phone.id ? now : now + offset;
    $('#flash').toggleAttribute('data-lit', shared % 1000 < FLASH && !Number.isNaN(offset));
  }

  private showDelay(): void {
    const delay = quantile(this.timing.delays(60), 0.5);
    $('#live').textContent = t.delay(Number.isNaN(delay) ? '…' : milliseconds(delay));
  }

  private finish(): void {
    if (trial !== this) return;
    const { phone, ours, theirs, timing, kinds } = this;
    const { close } = lobby.phone(phone.id) ?? phone;
    const local = isLocal(close, theirs ? [kinds.theirs, String(theirs.seen)] : [kinds.theirs]);
    trials.push({
      at: new Date().toISOString(),
      with: phone.device,
      invited: phone.invited,
      close,
      local,
      kinds,
      offset: timing.offset,
      ours,
      theirs,
      // Tenths are enough, and the file stays small.
      arrivals: timing.arrivals.map((arrival) => arrival.map((value) => Math.round(value * 10) / 10)),
    });
    remember('trials', trials);
    showResult(local, ours ?? null, theirs);
    setState('result');
    lobby.finish();
  }
}

function showResult(local: boolean, ours: Report | null, theirs: Report | undefined): void {
  document.body.toggleAttribute('data-empty', !ours);
  $('#share-result').textContent = '';
  if (!ours) return;
  const both = theirs ? [ours, theirs] : [ours];
  // The game is as good as the worse direction.
  const worse = (key: keyof Report) => Math.max(...both.map((report) => report[key]));
  const percent = (share: number) => new Intl.NumberFormat(language, { style: 'percent', maximumFractionDigits: 1 }).format(share);
  $('#way').textContent = local ? t.local : t.internet;
  $('#usual').textContent = milliseconds(worse('usual'));
  $('#most').textContent = milliseconds(worse('most'));
  $('#silence').textContent = milliseconds(worse('silence'));
  $('#packet-loss').textContent = percent(worse('lost'));
  $('#clocks').textContent = `± ${milliseconds(Math.max(ours.roundTrip / 2, CLOCK_STEP))}`;
  $('#warning').textContent = t.warning(percent(worse('usual') / 1000 / SHORTEST_FLIGHT));
}

// ---------------------------------------------------------------- input

$('#stop').addEventListener('click', () => lobby.stop());
$('#retry').addEventListener('click', () => location.reload());
$('#back').addEventListener('click', () => lobby.show('search'));
$('#again').addEventListener('click', () => lobby.askAgain());
$('#share').addEventListener('click', async () => {
  const result = await shareFile(t.connectionFile, { browser: navigator.userAgent, pace: PACE, trials });
  if (result !== 'cancelled') $('#share-result').textContent = t[result];
});

document.addEventListener('visibilitychange', () => {
  if (!document.hidden && trial) void keepAwake();
});

translate();
document.title = `Inertiapong: ${t.connectTitle}`;
lobby.open();
