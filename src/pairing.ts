/** What phones say to each other to agree on doing something. */
export const WORDS = ['ask', 'yes', 'no', 'stop'] as const;
export type Word = (typeof WORDS)[number];

export type Status = { is: 'idle' } | { is: 'asking' | 'asked' | 'together'; id: string };
/** Why it came to nothing. */
export type Refusal = 'declined' | 'stopped' | 'gone';

/**
 * Two phones agree to do something together: one asks, the other says yes. Every
 * phone can be in one such talk at a time. No network in here, so tests can
 * let two of them talk to each other.
 */
export class Pairing {
  status: Status = { is: 'idle' };
  private readonly say: (id: string, word: Word) => unknown;
  private readonly onChange: (status: Status, refusal?: { id: string; why: Refusal }) => void;

  constructor(say: Pairing['say'], onChange: Pairing['onChange']) {
    this.say = say;
    this.onChange = onChange;
  }

  ask(id: string): void {
    if (this.status.is !== 'idle') return;
    this.become({ is: 'asking', id });
    this.say(id, 'ask');
  }

  answer(yes: boolean): void {
    if (this.status.is !== 'asked') return;
    const { id } = this.status;
    this.say(id, yes ? 'yes' : 'no');
    this.become(yes ? { is: 'together', id } : { is: 'idle' });
  }

  /** Withdraws the question or ends what the two were doing. */
  stop(): void {
    if (this.status.is === 'idle') return;
    this.say(this.status.id, 'stop');
    this.become({ is: 'idle' });
  }

  /** Both are done, so there is nothing to tell the other one. */
  finish(): void {
    if (this.status.is === 'together') this.become({ is: 'idle' });
  }

  /** @param welcome nobody has to be asked, e.g. because the other phone scanned our code */
  hear(id: string, word: Word, welcome: boolean): void {
    const { status } = this;
    const same = status.is !== 'idle' && status.id === id;
    if (word === 'ask') {
      if (status.is === 'idle' && welcome) {
        this.say(id, 'yes');
        this.become({ is: 'together', id });
      } else if (status.is === 'idle') this.become({ is: 'asked', id });
      // Both asked at the same time. The other phone hears our question, too, and that is a yes.
      else if (same && status.is === 'asking') this.become({ is: 'together', id });
      else if (!same) this.say(id, 'no');
    } else if (word === 'yes') {
      if (same && status.is === 'asking') this.become({ is: 'together', id });
      // The yes came after we had withdrawn the question.
      else if (!same) this.say(id, 'stop');
    } else if (same) {
      this.become({ is: 'idle' }, { id, why: status.is === 'asking' ? 'declined' : 'stopped' });
    }
  }

  lose(id: string): void {
    if (this.status.is !== 'idle' && this.status.id === id) this.become({ is: 'idle' }, { id, why: 'gone' });
  }

  private become(status: Status, refusal?: { id: string; why: Refusal }): void {
    this.status = status;
    this.onChange(status, refusal);
  }
}
