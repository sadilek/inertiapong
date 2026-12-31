import { expect, test } from 'vitest';
import connect from '../connect.html?raw';
import index from '../index.html?raw';
import lobby from '../src/lobby.html?raw';
import { TEXTS, pickLanguage } from '../src/i18n.ts';

test.each([
  [['de-DE', 'en'], 'de'],
  [['de-AT'], 'de'],
  [['en-GB', 'de'], 'en'],
  // The first language the game speaks wins, even if it is not the first choice.
  [['fr-CH', 'de-CH', 'en'], 'de'],
  [['es', 'pt-BR'], 'en'],
  [[], 'en'],
])('%j gets %s', (preferred, expected) => {
  expect(pickLanguage(preferred)).toBe(expected);
});

test.each(Object.entries({ index, connect, lobby }))('every text the page %s refers to exists in both languages', (_, html) => {
  const keys = [...html.matchAll(/data-(?:text|label)="(.+?)"/g)].map((m) => m[1]);
  expect(keys.length).toBeGreaterThan(8);
  for (const texts of Object.values(TEXTS))
    for (const key of keys) expect(texts, key).toHaveProperty(key, expect.any(String));
});

test('every phone has a name in both languages', () => {
  expect(TEXTS.en.animals.length).toBe(TEXTS.de.animals.length);
  for (const { animals } of Object.values(TEXTS)) expect(new Set(animals).size).toBe(animals.length);
});
