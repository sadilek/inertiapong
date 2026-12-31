/** After so many ms without use, the browser forgets. */
const LIFETIME = 3_600_000;
/** Other games at the same address share the memory. */
const PREFIX = 'inertiapong.';

/**
 * Keeps something for an hour after its last use. The page loads anew now and then,
 * see `lobby.ts`, and while the player is in another app, e.g. to send the link, the
 * phone may even close it. The memory of a single tab would not be enough then.
 * @returns the value itself
 */
export function remember<T>(key: string, value: T): T {
  try {
    localStorage.setItem(PREFIX + key, JSON.stringify({ at: Date.now(), value }));
  } catch {
    // Blocked or full. Then it lasts until the page loads anew.
  }
  return value;
}

/** @returns undefined if there is nothing, or if it is too old */
export function recall<T>(key: string): T | undefined {
  try {
    const { at, value } = JSON.parse(localStorage.getItem(PREFIX + key) ?? '{}') as { at?: number; value?: T };
    if (at !== undefined && Math.abs(Date.now() - at) < LIFETIME) return value;
  } catch {
    // As above.
  }
  return undefined;
}
