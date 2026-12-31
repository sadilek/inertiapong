import { beforeEach, expect, test } from 'vitest';
import { Pairing, type Refusal, type Word } from '../src/pairing.ts';

/** Two phones, a and b. What they say arrives only with `deliver`. */
let a: Pairing;
let b: Pairing;
let post: { to: 'a' | 'b'; word: Word }[];
let refusals: Record<'a' | 'b', Refusal[]>;
let welcome: boolean;

const deliver = () => {
  while (post.length) {
    const { to, word } = post.shift()!;
    if (to === 'a') a.hear('b', word, welcome);
    else b.hear('a', word, welcome);
  }
};

beforeEach(() => {
  post = [];
  refusals = { a: [], b: [] };
  welcome = false;
  a = new Pairing((_, word) => post.push({ to: 'b', word }), (_, r) => r && refusals.a.push(r.why));
  b = new Pairing((_, word) => post.push({ to: 'a', word }), (_, r) => r && refusals.b.push(r.why));
});

const statuses = () => [a.status.is, b.status.is];

test('one asks, the other says yes', () => {
  a.ask('b');
  deliver();
  expect(statuses()).toEqual(['asking', 'asked']);
  b.answer(true);
  deliver();
  expect(statuses()).toEqual(['together', 'together']);
  a.finish();
  b.finish();
  expect(statuses()).toEqual(['idle', 'idle']);
  expect(refusals).toEqual({ a: [], b: [] });
});

test('no means no', () => {
  a.ask('b');
  deliver();
  b.answer(false);
  deliver();
  expect(statuses()).toEqual(['idle', 'idle']);
  expect(refusals).toEqual({ a: ['declined'], b: [] });
});

test('whoever is welcome does not have to wait for an answer', () => {
  welcome = true;
  a.ask('b');
  deliver();
  expect(statuses()).toEqual(['together', 'together']);
});

test('both ask at the same moment', () => {
  a.ask('b');
  b.ask('a');
  deliver();
  expect(statuses()).toEqual(['together', 'together']);
});

test('the yes crosses the withdrawal', () => {
  a.ask('b');
  deliver();
  a.stop();
  b.answer(true);
  deliver();
  expect(statuses()).toEqual(['idle', 'idle']);
});

test('one stops, the other notices', () => {
  welcome = true;
  a.ask('b');
  deliver();
  b.stop();
  deliver();
  expect(statuses()).toEqual(['idle', 'idle']);
  expect(refusals.a).toEqual(['stopped']);
});

test('a busy phone turns down a third one and carries on', () => {
  welcome = true;
  a.ask('b');
  deliver();
  const said: [string, Word][] = [];
  const busy = new Pairing((id, word) => said.push([id, word]), () => {});
  busy.ask('x');
  busy.hear('y', 'ask', true);
  expect(said).toEqual([['x', 'ask'], ['y', 'no']]);
  expect(busy.status).toEqual({ is: 'asking', id: 'x' });
});

test('losing the other phone ends it, losing a stranger does not', () => {
  a.ask('b');
  a.lose('c');
  expect(a.status.is).toBe('asking');
  a.lose('b');
  expect(a.status.is).toBe('idle');
  expect(refusals.a).toEqual(['gone']);
});
