import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { recall, remember } from '../src/memory.ts';

const MINUTE = 60_000;
let kept: Map<string, string>;

beforeEach(() => {
  kept = new Map();
  vi.useFakeTimers();
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => kept.get(key) ?? null,
    setItem: (key: string, value: string) => void kept.set(key, value),
  });
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.resetModules();
});

test('forgets an hour after the last use', () => {
  expect(recall('code')).toBeUndefined();
  expect(remember('code', 'abc')).toBe('abc');
  vi.advanceTimersByTime(50 * MINUTE);
  remember('code', recall('code'));
  vi.advanceTimersByTime(50 * MINUTE);
  expect(recall('code')).toBe('abc');
  vi.advanceTimersByTime(20 * MINUTE);
  expect(recall('code')).toBeUndefined();
});

test('works without storage and with rubbish in it', () => {
  kept.set('inertiapong.code', 'rubbish');
  expect(recall('code')).toBeUndefined();
  vi.stubGlobal('localStorage', undefined);
  expect(remember('code', 'abc')).toBe('abc');
  expect(recall('code')).toBeUndefined();
});

/** Opens the page at an address that ends like this. */
async function open(hash: string) {
  vi.resetModules();
  const location = { hash, pathname: '/', search: '' };
  vi.stubGlobal('location', location);
  vi.stubGlobal('history', { replaceState: () => void (location.hash = '') });
  vi.stubGlobal('addEventListener', () => {});
  return { location, ...(await import('../src/invitation.ts')) };
}

test('the code stays the same when the page loads anew', async () => {
  const code = (await open('')).ownCode();
  expect(code).toMatch(/^[a-z0-9]{12}$/);
  expect((await open('')).ownCode()).toBe(code);
});

test('the link of another phone is an invitation, the own one is not', async () => {
  const code = (await open('')).ownCode();
  const guest = await open('#abcdefgh1234');
  expect([guest.invitation, guest.isOwnLink]).toEqual(['abcdefgh1234', false]);
  const owner = await open(`#${code}`);
  expect([owner.invitation, owner.isOwnLink, owner.location.hash]).toEqual([undefined, true, '']);
  expect(owner.ownCode()).toBe(code);
});
