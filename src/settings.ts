export type Reach = 'short' | 'medium' | 'far';

/** Remembered between visits. Storage can be blocked, the game works without it. */
export interface Settings {
  /** How far to tilt. */
  reach: Reach;
  sound: boolean;
}

/** Angle from the middle to the edge of the court in rad. */
export const REACHES: Record<Reach, number> = {
  short: (10 * Math.PI) / 180,
  medium: (15 * Math.PI) / 180,
  far: (22 * Math.PI) / 180,
};

const KEY = 'inertiapong';
const DEFAULTS: Settings = { reach: 'medium', sound: true };

export function loadSettings(): Settings {
  try {
    const settings: Settings = { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') };
    return REACHES[settings.reach] ? settings : { ...DEFAULTS };
  } catch {
    return { ...DEFAULTS };
  }
}

export function saveSettings(settings: Settings): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(settings));
  } catch {
    // Private window or blocked storage: the settings last for this visit.
  }
}
