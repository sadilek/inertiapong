import { expect, test } from 'vitest';
import { networkOf } from '../src/address.ts';

test.each([
  ['203.0.113.7', '203.0.113.7'],
  // Two devices in the same home.
  ['2001:db8:1:2:aaaa:bbbb:cccc:dddd', '2001:db8:1:2'],
  ['2001:db8:1:2::5', '2001:db8:1:2'],
  // The gap can lie in the first half, and zeros can be written out.
  ['2001:db8::1:2:3:4', '2001:db8:0:0'],
  ['2001:0DB8:0001:0002::1', '2001:db8:1:2'],
  ['::1', '0:0:0:0'],
  ['b2c1f0de-1111-4222-8333-444455556666.local', null],
  ['', null],
])('%s belongs to %s', (address, network) => {
  expect(networkOf(address)).toBe(network);
});
