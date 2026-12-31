let wakeLock: WakeLockSentinel | null = null;

/** Nobody touches the screen while playing, so the phone would switch it off. */
export async function keepAwake(): Promise<void> {
  if (wakeLock && !wakeLock.released) return;
  wakeLock = (await navigator.wakeLock?.request('screen').catch(() => null)) ?? null;
}
