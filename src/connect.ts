/** The page that connects two phones and measures how well that works. */
import { encode } from 'uqr';
import './style.css';
import './connect.css';
import { findNetwork } from './address.ts';
import { keepAwake } from './awake.ts';
import { SHORTEST_FLIGHT } from './game.ts';
import { language, t, translatePage } from './i18n.ts';
import { Nearby, isLocal, kindsOfAddress, thisDevice, type Card, type Phone } from './nearby.ts';
import { Pairing, type Status } from './pairing.ts';
import { shareFile } from './share.ts';
import { Timing, isReport, quantile, type Report } from './timing.ts';

type State = Exclude<Status['is'], 'idle'> | 'search' | 'result' | 'error';

/** Length of a test in ms, long enough for the hiccups that Wi-Fi has now and then. */
const LENGTH = 30_000;
/** As often as the game will send, once for every measurement of the motion sensor. */
const PACE = 1000 / 60;
/** After its test, a phone waits this many ms for the numbers of the other one. */
const PATIENCE = 3000;
/** Browsers show the time only this exactly, in ms. */
const CLOCK_STEP = 1;
/** The square lights up once every second, for this many ms. */
const FLASH = 150;
/**
 * Whoever was away for this many ms, e.g. in another app, loads the page anew. The
 * connections are probably gone, and the others find a new phone much sooner than
 * one that they have already met.
 */
const AWAY = 5000;

const $ = <T extends Element = HTMLElement>(selector: string) => document.querySelector<T>(selector)!;

const nearby = new Nearby();
const pairing = new Pairing(
  (id, word) => nearby.say(id, word),
  (status, refusal) => {
    if (refusal) note(t[refusal.why](nameOf(nearby.phones.get(refusal.id) ?? partner)));
    follow(status);
  },
);

/** Remembered until the tab is closed, because the page loads anew now and then, see `AWAY`. */
function remember(key: string, value: unknown): void {
  try {
    sessionStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Blocked or full. Then it lasts until the page loads anew.
  }
}

function recall<T>(key: string, fresh: () => T): T {
  try {
    const kept = sessionStorage.getItem(key);
    if (kept) return JSON.parse(kept) as T;
  } catch {
    // As above.
  }
  const value = fresh();
  remember(key, value);
  return value;
}

const randomCode = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), (byte) => (byte % 36).toString(36)).join('');

/** A code in the address means that this phone scanned the one of another phone. */
const invitation = /^#([a-z0-9]{8,32})$/.exec(location.hash)?.[1];
const code = invitation ?? recall('code', randomCode);
const card: Card = {
  animal: recall('animal', () => Math.floor(Math.random() * t.animals.length)),
  device: thisDevice(),
  host: !invitation,
};

let state: State = 'search';
/** The phone of the current or last test. */
let partner: Phone | undefined;
let trial: Trial | undefined;
/** All tests of this visit, for sharing. */
const trials = recall<unknown[]>('trials', () => []);
/** With these, a test has already taken place, so nobody has to say yes again. */
const familiar = new Set<string>();
/** Whoever scanned a code asks on its own, but only once. */
let greeted = false;
let hiddenSince = 0;
let stale = false;

const nameOf = (phone: Card | undefined) => (phone && t.animals[phone.animal]) ?? '?';
const number = (value: number, digits = 0) =>
  new Intl.NumberFormat(language, { maximumFractionDigits: digits, minimumFractionDigits: digits }).format(value);
const milliseconds = (value: number) => t.ms(number(value, value < 10 ? 1 : 0));

function setState(next: State): void {
  if (state === next) return;
  state = document.body.dataset.state = next;
  // Tells screen readers what is new.
  $(`[data-for="${next}"] .title`).focus?.();
}

const note = (text: string) => void ($('#note').textContent = text);

function fail(text: string): void {
  $('#error-text').textContent = text;
  setState('error');
}

// ---------------------------------------------------------------- finding each other

const link = `${location.origin}${location.pathname}#${code}`;

async function search(): Promise<void> {
  nearby.join(`code ${code}`, card, true);
  if (invitation) return;
  const network = await findNetwork();
  $('#hint').textContent = network ? t.searching : t.unknownNetwork;
  if (network) nearby.join(`network ${network}`, card, false);
}

function list(): void {
  const items = [...nearby.phones.values()].map((phone) => {
    const button = document.createElement('button');
    button.type = 'button';
    const device = document.createElement('small');
    device.textContent = phone.device === 'computer' ? t.computer : phone.device;
    button.append(nameOf(phone), device);
    button.addEventListener('click', () => {
      note('');
      pairing.ask(phone.id);
    });
    const item = document.createElement('li');
    item.append(button);
    return item;
  });
  $('#phones').replaceChildren(...items);
  if (items.length) $('#hint').textContent = t.found;
  else if ($('#hint').textContent === t.found) $('#hint').textContent = t.searching;
}

nearby.onChange = () => {
  list();
  // Scanning the code was the question already.
  if (!invitation || greeted) return;
  const host = [...nearby.phones.values()].find((phone) => phone.host);
  if (!host) return;
  greeted = true;
  document.body.removeAttribute('data-invited');
  pairing.ask(host.id);
};
nearby.onLeave = (id) => pairing.lose(id);
nearby.onWord = (phone, word) => pairing.hear(phone.id, word, phone.invited || familiar.has(phone.id));
nearby.onReport = (phone, report) => {
  if (phone.id === partner?.id && isReport(report)) trial?.compare(report);
};
nearby.onTrouble = (trouble) => {
  if (trouble === 'no connection') note(t.noConnection);
  else if (!nearby.phones.size) fail(t.noRelay);
};

function follow(status: Status): void {
  if (status.is === 'idle') {
    trial?.end();
    trial = undefined;
    if (state !== 'result') setState('search');
    return;
  }
  partner = nearby.phones.get(status.id) ?? partner;
  $('#asking-title').textContent = t.asking(nameOf(partner));
  $('#asked-title').textContent = t.asked(nameOf(partner));
  if (status.is === 'together' && partner) trial = new Trial(partner);
  setState(status.is);
}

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
    familiar.add(phone.id);
    note('');
    void keepAwake();
    phone.fast.onmessage = ({ data }) => this.timing.receive(data, performance.now());
    this.timers = [setInterval(() => this.send(), PACE), setInterval(() => this.showDelay(), 500)];
    this.showDelay();
    this.frame = requestAnimationFrame(() => this.draw());
  }

  /** The numbers of the other phone are about our packets. */
  compare(theirs: Report): void {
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
    if (this.ours) nearby.report(this.phone.id, { ...this.ours, seen: this.kinds.theirs });
    if (this.theirs) this.finish();
  }

  private draw(): void {
    this.frame = requestAnimationFrame(() => this.draw());
    const now = performance.now();
    $('#seconds').textContent = t.secondsLeft(Math.max(0, Math.ceil((LENGTH - (now - this.start)) / 1000)));
    // Both go by the clock of the phone whose id comes first.
    const { offset } = this.timing;
    const shared = nearby.id < this.phone.id ? now : now + offset;
    $('#flash').toggleAttribute('data-lit', shared % 1000 < FLASH && !Number.isNaN(offset));
  }

  private showDelay(): void {
    const delay = quantile(this.timing.delays(60), 0.5);
    $('#live').textContent = t.delay(Number.isNaN(delay) ? '…' : milliseconds(delay));
  }

  private finish(): void {
    if (trial !== this) return;
    const { phone, ours, theirs, timing, kinds } = this;
    const local = isLocal(theirs ? [kinds.theirs, String(theirs.seen)] : [kinds.theirs]);
    trials.push({
      at: new Date().toISOString(),
      with: phone.device,
      invited: phone.invited,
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
    pairing.finish();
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

$('#cancel').addEventListener('click', () => pairing.stop());
$('#stop').addEventListener('click', () => pairing.stop());
$('#yes').addEventListener('click', () => pairing.answer(true));
$('#no').addEventListener('click', () => pairing.answer(false));
$('#retry').addEventListener('click', () => location.reload());
$('#back').addEventListener('click', () => {
  setState('search');
  if (stale) location.reload();
});
$('#again').addEventListener('click', () => {
  if (partner && nearby.phones.has(partner.id)) pairing.ask(partner.id);
  else {
    note(t.gone(nameOf(partner)));
    setState('search');
  }
});
$('#instead').addEventListener('click', () => location.assign(location.pathname));
$('#link').addEventListener('click', async () => {
  try {
    if (navigator.share) await navigator.share({ title: document.title, url: link });
    else {
      await navigator.clipboard.writeText(link);
      $('#link-result').textContent = t.copied;
    }
  } catch {
    // Changed their mind.
  }
});
$('#share').addEventListener('click', async () => {
  const result = await shareFile(t.connectionFile, { browser: navigator.userAgent, pace: PACE, trials });
  if (result !== 'cancelled') $('#share-result').textContent = t[result];
});

document.addEventListener('visibilitychange', () => {
  if (document.hidden) hiddenSince = performance.now();
  else {
    if (trial) void keepAwake();
    if (performance.now() - hiddenSince < AWAY) return;
    if (state === 'search') location.reload();
    else stale = true;
  }
});

// Says goodbye, otherwise the others would still see this phone for a while.
addEventListener('pagehide', () => void nearby.leave());
addEventListener('pageshow', ({ persisted }) => {
  if (persisted) location.reload();
});

// Scanning a second code changes only the end of the address, which does not load the page again.
addEventListener('hashchange', () => location.reload());

translatePage();
document.title = `Inertiapong: ${t.connectTitle}`;
document.body.toggleAttribute('data-invited', !!invitation);
$('#you').textContent = t.youAre(nameOf(card));

const { data: squares, size } = encode(link, { border: 4 });
$('#qr').setAttribute('viewBox', `0 0 ${size} ${size}`);
$('#qr path').setAttribute('d', squares.flatMap((row, y) => row.map((dark, x) => (dark ? `M${x} ${y}h1v1h-1z` : ''))).join(''));

if ('RTCPeerConnection' in window) void search();
else fail(t.noWebRtc);
