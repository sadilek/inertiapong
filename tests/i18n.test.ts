import { expect, test } from 'vitest';
import html from '../index.html?raw';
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

test('every text the page refers to exists in both languages', () => {
  const keys = [...html.matchAll(/data-(?:text|label)="(.+?)"/g)].map((m) => m[1]);
  expect(keys.length).toBeGreaterThan(20);
  for (const texts of Object.values(TEXTS))
    for (const key of keys) expect(texts, key).toHaveProperty(key, expect.any(String));
});
