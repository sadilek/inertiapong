/**
 * Browsers do not tell how large the display is. These densities in CSS pixels per
 * inch are in the middle of what is sold, so lengths are right to about 10 %.
 */
const PHONE = 150;
const TABLET = 132;
const INCH = 0.0254;

/** Length in m of a number of CSS pixels on a display of this size in CSS pixels. */
export function metres(pixels: number, { width, height }: { width: number; height: number }): number {
  return (pixels / (Math.min(width, height) > 600 ? TABLET : PHONE)) * INCH;
}
