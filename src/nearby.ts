import { joinRoom, type Room } from 'trystero';
import { WORDS, type Word } from './pairing.ts';

/** Both phones need the same one to meet. */
const APP = 'sadilek.github.io/inertiapong';
/** Number of the data channel for what has to be quick. Trystero has its own for the rest. */
const FAST_CHANNEL = 100;

export const DEVICES = ['iPhone', 'iPad', 'Android', 'computer'] as const;
export type Device = (typeof DEVICES)[number];

/** How a phone introduces itself. */
export interface Card {
  /** Number of its name in the list of animals, which every phone shows in its own language. */
  animal: number;
  device: Device;
  /** It shows the code that others scan. */
  host: boolean;
}

export interface Phone extends Card {
  id: string;
  /** Not just somebody in the same network, but someone who has the code. */
  invited: boolean;
  /** It has the same public address, so it is behind the same router. */
  close: boolean;
  connection: RTCPeerConnection;
  /** Here, packets can get lost, but none has to wait for a lost one. */
  fast: RTCDataChannel;
}

export type Trouble = 'no relay' | 'no connection';

export function thisDevice(agent = navigator.userAgent): Device {
  return DEVICES.find((device) => agent.includes(device)) ?? 'computer';
}

interface Actions {
  say: (word: Word, id: string) => Promise<void>;
  report: (report: unknown, id: string) => void;
  /** Tells everyone our new name. */
  rename: (animal: number) => void;
}

/**
 * The phones that can be reached. They meet in rooms: everybody who joins a room
 * of the same name gets a direct connection to everybody else in it. The public
 * servers that introduce them see only scrambled names and nothing of the rest.
 */
export class Nearby {
  readonly phones = new Map<string, Phone>();
  onChange = (): void => {};
  onLeave = (_id: string): void => {};
  onWord = (_phone: Phone, _word: Word): void => {};
  onReport = (_phone: Phone, _report: unknown): void => {};
  onTrouble = (_trouble: Trouble): void => {};
  /** Our own id, the same in all rooms. */
  id = '';

  private readonly rooms = new Map<Room, Actions>();
  private readonly channels = new WeakMap<RTCPeerConnection, RTCDataChannel>();

  /**
   * @param name everyone who joins the same one meets
   * @param invited they all have the code, otherwise they all have the same public address
   */
  join(name: string, card: Card, invited: boolean): void {
    // Without a stored identity, nobody can recognise a phone on the next visit.
    const room = joinRoom({ appId: APP, identity: 'none', relayConfig: { warnOnRelayFailure: false } }, name);
    const cards = room.makeAction<{ animal: number; device: string; host: boolean }>('card');
    const words = room.makeAction<string>('word');
    const reports = room.makeAction<Record<string, number | string>>('report');
    this.rooms.set(room, {
      say: (word, id) => words.send(word, { target: id }).then(() => {}, () => {}),
      report: (report, id) => void reports.send(report as Record<string, number | string>, { target: id }).catch(() => {}),
      rename: (animal) => {
        card = { ...card, animal };
        void cards.send({ ...card }).catch(() => {});
      },
    });

    void room.getSelf().then(({ peerId }) => (this.id = peerId));
    room.onPeerJoin(({ peerId }) => {
      this.channel(room, peerId);
      void cards.send({ ...card }, { target: peerId }).catch(() => {});
    });
    cards.onMessage((data, { peerId }) => {
      const connection = room.getPeers()[peerId]?.connection;
      const fast = this.channel(room, peerId);
      const theirs = readCard(data);
      if (!connection || !fast || !theirs) return;
      const before = this.phones.get(peerId);
      this.phones.set(peerId, {
        ...theirs,
        id: peerId,
        invited: invited || !!before?.invited,
        close: !invited || !!before?.close,
        connection,
        fast,
      });
      this.onChange();
    });
    words.onMessage((word, { peerId }) => {
      const phone = this.phones.get(peerId);
      if (phone && WORDS.includes(word as Word)) this.onWord(phone, word as Word);
    });
    reports.onMessage((report, { peerId }) => {
      const phone = this.phones.get(peerId);
      if (phone) this.onReport(phone, report);
    });
    room.onPeerLeave(({ peerId }) => {
      if ([...this.rooms.keys()].some((other) => other !== room && peerId in other.getPeers())) return;
      if (!this.phones.delete(peerId)) return;
      this.onLeave(peerId);
      this.onChange();
    });
    room.onError(({ code }) => {
      if (code === 'relay-failed') this.onTrouble('no relay');
      else if (code === 'peer-connect-failed') this.onTrouble('no connection');
    });
  }

  async say(id: string, word: Word): Promise<void> {
    await this.actions(id)?.say(word, id);
  }

  report(id: string, report: unknown): void {
    this.actions(id)?.report(report, id);
  }

  rename(animal: number): void {
    for (const { rename } of this.rooms.values()) rename(animal);
  }

  async leave(): Promise<void> {
    const rooms = [...this.rooms.keys()];
    this.rooms.clear();
    this.phones.clear();
    await Promise.allSettled(rooms.map((room) => room.leave()));
  }

  private actions(id: string): Actions | undefined {
    for (const [room, actions] of this.rooms) if (id in room.getPeers()) return actions;
    return undefined;
  }

  /** Both sides open the channel under the same number, so it exists without any talk about it. */
  private channel(room: Room, id: string): RTCDataChannel | undefined {
    const connection = room.getPeers()[id]?.connection;
    if (!connection) return undefined;
    let channel = this.channels.get(connection);
    if (!channel) {
      channel = connection.createDataChannel('fast', { negotiated: true, id: FAST_CHANNEL, ordered: false, maxRetransmits: 0 });
      channel.binaryType = 'arraybuffer';
      this.channels.set(connection, channel);
    }
    return channel;
  }
}

function readCard(data: unknown): Card | null {
  if (typeof data !== 'object' || data === null) return null;
  const { animal, device, host } = data as Record<string, unknown>;
  if (!Number.isInteger(animal) || !DEVICES.includes(device as Device)) return null;
  return { animal: animal as number, device: device as Device, host: host === true };
}

/**
 * The kinds of address over which the packets run, never the addresses themselves:
 * `host` belongs to the phone, `prflx` turned up only while connecting, `srflx` is
 * the public one of the router.
 */
export async function kindsOfAddress(connection: RTCPeerConnection): Promise<{ ours: string; theirs: string }> {
  const stats = new Map<string, Record<string, unknown>>();
  (await connection.getStats()).forEach((entry) => stats.set(entry.id, entry));
  const all = [...stats.values()];
  const transport = all.find((entry) => entry.type === 'transport' && entry.selectedCandidatePairId);
  const pair =
    stats.get(String(transport?.selectedCandidatePairId)) ??
    all.find((entry) => entry.type === 'candidate-pair' && entry.state === 'succeeded' && entry.nominated);
  const kind = (id: unknown) => String(stats.get(String(id))?.candidateType ?? 'unknown');
  return { ours: kind(pair?.localCandidateId), theirs: kind(pair?.remoteCandidateId) };
}

/**
 * Whether the packets stay in the same network. Over the internet, at least one of
 * the two phones sees the other one at the public address of its router. With IPv6,
 * phones see each other at public addresses even on the same Wi-Fi, so this can be
 * told only if they met there.
 * @param close both have the same public address
 * @param seen how each phone sees the other one
 */
export const isLocal = (close: boolean, seen: string[]): boolean =>
  close || seen.every((kind) => kind === 'host' || kind === 'prflx');
