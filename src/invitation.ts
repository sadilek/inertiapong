/** A code in the address means that this phone scanned the one of another phone, or got the link. */
export let invitation = /^#([a-z0-9]{8,32})$/.exec(location.hash)?.[1];

/** So that the next visit does not begin with an old invitation. */
export function forgetInvitation(): void {
  invitation = undefined;
  if (location.hash) history.replaceState(null, '', location.pathname + location.search);
}

// Scanning a second code changes only the end of the address, which does not load the page again.
addEventListener('hashchange', () => location.reload());
