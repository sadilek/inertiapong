import { expect, test } from 'vitest';
import { isLocal, thisDevice } from '../src/nearby.ts';

test.each([
  [['host', 'host'], true],
  // Safari hides its address, so it turns up only while connecting.
  [['prflx', 'host'], true],
  // One of the two sits behind a router that uses a new address for every connection.
  [['prflx', 'srflx'], false],
  [['srflx'], false],
  [['unknown'], false],
])('seen as %j: local %s', (seen, local) => {
  expect(isLocal(seen)).toBe(local);
});

test.each([
  ['Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 Version/27.1 Mobile/15E148 Safari/604.1', 'iPhone'],
  ['Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 Chrome/159.0.0.0 Mobile Safari/537.36', 'Android'],
  ['Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/27.1 Safari/605.1.15', 'computer'],
])('%s', (agent, device) => {
  expect(thisDevice(agent)).toBe(device);
});
