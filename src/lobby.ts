import { encode } from 'uqr';
import './lobby.css';
import sections from './lobby.html?raw';
import { findNetwork } from './address.ts';
import { t, translate } from './i18n.ts';
import { forgetInvitation, invitation, ownCode } from './invitation.ts';
import { Nearby, thisDevice, type Card, type Phone } from './nearby.ts';
import { Pairing, type Status, type Word } from './pairing.ts';
import { recall, remember } from './memory.ts';

/** After this many ms in another app, the connections are probably gone. */
const AWAY = 5000;

type Screen = 'search' | 'asking' | 'asked';

interface Options {
  /** Phones find only those that are here for the same purpose. */
  purpose: string;
  title: string;
  /** What to do on the other phone. */
  searching: string;
  /** The question whether to do something together. */
  asked: (name: string) => string;
  show: (screen: Screen) => void;
  together: (partner: Phone) => void;
  /** Whatever the two were doing is over, or never began. */
  apart: () => void;
  fail: (message: string) => void;
  /** Without it, there is no way back. */
  leave?: () => void;
  /** Loads the page anew. */
  renew: () => void;
}

const $ = <T extends Element = HTMLElement>(selector: string) => document.querySelector<T>(selector)!;
export const nameOf = (phone: Card | undefined): string => (phone && t.animals[phone.animal]) ?? '?';

/**
 * The screens on which two phones find each other and agree to do something
 * together. They bring their own part of the page.
 */
export class Lobby {
  onReport = (_phone: Phone, _report: unknown): void => {};
  private readonly options: Options;
  private readonly pairing: Pairing;
  private nearby: Nearby | undefined;
  private animal = remember('animal', recall<number>('animal') ?? Math.floor(Math.random() * t.animals.length));
  /** With our code at the end. Others get it as a picture or as a link. */
  private readonly link = `${location.origin}${location.pathname}#${ownCode()}`;
  /** Null while the page shows something else. */
  private screen: Screen | null = null;
  private partner: Phone | undefined;
  /** With these we have already done something, so nobody has to say yes again. */
  private readonly familiar = new Set<string>();
  /** Whoever scanned a code or followed a link asks on its own, but only once. */
  private greet: (() => void) | undefined;
  /** The last word has to be out before we leave. */
  private said: Promise<void> = Promise.resolve();
  private hiddenSince = 0;
  /** The next search needs a new page: the others find a new phone much sooner than one that they have already met. */
  private stale = false;
  /** The page itself says what comes next. */
  private quiet = false;

  constructor(options: Options) {
    this.options = options;
    this.pairing = new Pairing(
      (id, word) => (this.said = this.nearby?.say(id, word) ?? this.said),
      (status, refusal) => {
        if (refusal) this.note(t[refusal.why](nameOf(this.nearby?.phones.get(refusal.id) ?? this.partner)));
        this.follow(status);
      },
    );
    $('main').insertAdjacentHTML('beforeend', sections);
    translate($('main'));
    $('#search-title').textContent = options.title;
    $('#leave').hidden = !options.leave;
    this.drawCode();
    this.listen();
  }

  /** Begins to look for others, and can be found from now on. */
  open(): void {
    if (this.nearby) this.close();
    this.note('');
    this.showName();
    document.body.toggleAttribute('data-invited', !!invitation);
    this.show('search');
    if ('RTCPeerConnection' in window) void this.search();
    else this.options.fail(t.noWebRtc);
  }

  /** Nobody can find us any more. */
  close(): void {
    const { nearby } = this;
    this.quiet = true;
    this.pairing.stop();
    this.quiet = false;
    this.nearby = undefined;
    this.screen = null;
    void this.said.then(() => nearby?.leave());
  }

  get id(): string {
    return this.nearby?.id ?? '';
  }

  /** The latest about a phone that is still there. */
  phone(id: string): Phone | undefined {
    return this.nearby?.phones.get(id);
  }

  report(id: string, report: unknown): void {
    this.nearby?.report(id, report);
  }

  /** Asks the last partner again. */
  askAgain(): void {
    if (this.partner && this.phone(this.partner.id)) this.pairing.ask(this.partner.id);
    else {
      this.note(t.gone(nameOf(this.partner)));
      this.show('search');
    }
  }

  stop(): void {
    this.pairing.stop();
  }

  /** Both are done, so there is nothing to tell the other one. */
  finish(): void {
    this.quiet = true;
    this.pairing.finish();
    this.quiet = false;
  }

  show(screen: Screen): void {
    if (screen === 'search' && this.stale) {
      this.options.renew();
      return;
    }
    this.screen = screen;
    this.options.show(screen);
    // Tells screen readers what is new.
    $(`[data-for="${screen}"] .title`).focus();
  }

  private note(text: string): void {
    $('#note').textContent = text;
  }

  // ---------------------------------------------------------------- finding each other

  private async search(): Promise<void> {
    const { options } = this;
    const nearby = (this.nearby = new Nearby());
    const card = (): Card => ({ animal: this.animal, device: thisDevice() });
    this.greet = undefined;
    const isOver = () => this.nearby !== nearby;
    nearby.onChange = () => {
      if (isOver()) return;
      this.avoidTwins(nearby);
      this.list(nearby);
      // Scanning the code was the question already. The other phone shows it, or it followed the same link.
      const [other] = nearby.phones.values();
      if (!this.greet || !other) return;
      this.greet();
      this.pairing.ask(other.id);
    };
    nearby.onLeave = (id) => void (isOver() || this.pairing.lose(id));
    nearby.onWord = (phone, word: Word) => {
      if (!isOver()) this.pairing.hear(phone.id, word, phone.invited || this.familiar.has(phone.id));
    };
    nearby.onReport = (phone, report) => this.onReport(phone, report);
    nearby.onTrouble = (trouble) => {
      if (isOver()) return;
      if (trouble === 'no connection') this.note(t.noConnection);
      else if (!nearby.phones.size) options.fail(t.noRelay);
    };

    $('#hint').textContent = options.searching;
    this.list(nearby);
    if (invitation) {
      nearby.join(`${options.purpose} code ${invitation}`, card(), true);
      await new Promise<void>((resolve) => (this.greet = resolve));
      this.greet = undefined;
      document.body.removeAttribute('data-invited');
      if (isOver()) return;
    }
    nearby.join(`${options.purpose} code ${ownCode()}`, card(), true);
    const network = await findNetwork();
    if (isOver()) return;
    if (network) nearby.join(`${options.purpose} network ${network}`, card(), false);
    else if (!nearby.phones.size) $('#hint').textContent = t.unknownNetwork;
  }

  /** Of two phones with the same name, one takes another. */
  private avoidTwins(nearby: Nearby): void {
    const phones = [...nearby.phones.values()];
    if (!phones.some(({ animal, id }) => animal === this.animal && id < nearby.id)) return;
    const free = t.animals.map((_, animal) => animal).filter((animal) => !phones.some((phone) => phone.animal === animal));
    this.animal = free[Math.floor(Math.random() * free.length)] ?? this.animal;
    remember('animal', this.animal);
    this.showName();
    nearby.rename(this.animal);
  }

  private showName(): void {
    $('#you').textContent = t.youAre(t.animals[this.animal]);
  }

  private list(nearby: Nearby): void {
    const items = [...nearby.phones.values()].map((phone) => {
      const button = document.createElement('button');
      button.type = 'button';
      const device = document.createElement('small');
      device.textContent = phone.device === 'computer' ? t.computer : phone.device;
      button.append(nameOf(phone), device);
      button.addEventListener('click', () => {
        this.note('');
        this.pairing.ask(phone.id);
      });
      const item = document.createElement('li');
      item.append(button);
      return item;
    });
    $('#phones').replaceChildren(...items);
    const hint = $('#hint');
    if (items.length) hint.textContent = t.found;
    else if (hint.textContent === t.found) hint.textContent = this.options.searching;
  }

  private follow(status: Status): void {
    if (status.is === 'idle') {
      this.options.apart();
      if (!this.quiet) this.show('search');
      return;
    }
    this.partner = this.phone(status.id) ?? this.partner;
    if (!this.partner) return;
    $('#asking-title').textContent = t.asking(nameOf(this.partner));
    $('#asked-title').textContent = this.options.asked(nameOf(this.partner));
    if (status.is === 'together') {
      this.familiar.add(this.partner.id);
      this.note('');
      this.screen = null;
      this.options.together(this.partner);
    } else this.show(status.is);
  }

  // ---------------------------------------------------------------- input

  private drawCode(): void {
    const { data, size } = encode(this.link, { border: 4 });
    $('#qr').setAttribute('viewBox', `0 0 ${size} ${size}`);
    $('#qr path').setAttribute('d', data.flatMap((row, y) => row.map((dark, x) => (dark ? `M${x} ${y}h1v1h-1z` : ''))).join(''));
  }

  private async shareLink(): Promise<void> {
    try {
      if (navigator.share) await navigator.share({ title: document.title, url: this.link });
      else {
        await navigator.clipboard.writeText(this.link);
        $('#link-result').textContent = t.copied;
      }
    } catch {
      // Changed their mind.
    }
  }

  private listen(): void {
    $('#cancel').addEventListener('click', () => this.pairing.stop());
    $('#yes').addEventListener('click', () => this.pairing.answer(true));
    $('#no').addEventListener('click', () => this.pairing.answer(false));
    $('#instead').addEventListener('click', () => {
      forgetInvitation();
      this.close();
      this.open();
    });
    $('#link').addEventListener('click', () => void this.shareLink());
    $('#leave').addEventListener('click', () => this.options.leave?.());

    document.addEventListener('visibilitychange', () => {
      const searching = this.screen === 'search';
      if (document.hidden) {
        this.hiddenSince = performance.now();
        if (!searching) return;
        // Nobody could answer here. And if the player opens the own link, others must not meet this page instead.
        const { nearby } = this;
        this.nearby = undefined;
        this.stale = true;
        void nearby?.leave();
      } else {
        if (this.nearby && performance.now() - this.hiddenSince > AWAY) this.stale = true;
        if (searching && this.stale) this.show('search');
      }
    });
    // Says goodbye, otherwise the others would still see this phone for a while.
    addEventListener('pagehide', () => void this.nearby?.leave());
    addEventListener('pageshow', ({ persisted }) => {
      if (persisted && (this.nearby || this.screen)) this.options.renew();
    });
  }
}
