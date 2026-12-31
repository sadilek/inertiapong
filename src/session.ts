/** Remembered until the tab is closed, because the page loads anew now and then, see `lobby.ts`. */
export function remember(key: string, value: unknown): void {
  try {
    sessionStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Blocked or full. Then it lasts until the page loads anew.
  }
}

export function recall<T>(key: string, fresh: () => T): T {
  try {
    const kept = sessionStorage.getItem(key);
    if (kept) return JSON.parse(kept) as T;
  } catch {
    // As above.
  }
  const value = fresh();
  remember(key, value);
  return value;
}
