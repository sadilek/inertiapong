import { recall, remember } from './memory.ts';

const randomCode = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), (byte) => (byte % 36).toString(36)).join('');

/** Others get it as a picture or as a link, which has to work even if this page loads anew in the meantime. */
export const ownCode = (): string => remember('code', recall<string>('code') ?? randomCode());

const given = /^#([a-z0-9]{8,32})$/.exec(location.hash)?.[1];

/** Whoever follows the own link does not want to play against anybody else, but to get back here. */
export const isOwnLink = given !== undefined && given === recall<string>('code');

/** A code in the address means that this phone scanned the one of another phone, or got the link. */
export let invitation = isOwnLink ? undefined : given;

/** So that the next visit does not begin with an old invitation. */
export function forgetInvitation(): void {
  invitation = undefined;
  if (location.hash) history.replaceState(null, '', location.pathname + location.search);
}

if (isOwnLink) forgetInvitation();

// Scanning a second code changes only the end of the address, which does not load the page again.
addEventListener('hashchange', () => location.reload());
