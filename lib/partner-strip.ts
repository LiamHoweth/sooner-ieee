/**
 * Sizing and layout math for partner logos: the home page's PartnerStrip and the Partners
 * page's logo wall (PartnerGrid).
 *
 * Optical size: logos come in every shape, from Chevron's near-square mark (0.9:1) to NVIDIA's
 * wide wordmark (5.5:1). Equal heights make wide logos huge; equal widths make square ones huge.
 * So each logo's height is `base × aspect^OPTICAL_EXPONENT`, which makes its width
 * `base × aspect^(1 + OPTICAL_EXPONENT)`. `logoUnits` returns that width in multiples of the
 * base size; the CSS multiplies it by `--partner-logo` (strip) or `--partner-grid-logo` (wall).
 *
 * The strip: when every logo fits in one row inside the page container, with room to spare,
 * it is a still, centred row. Below that width it glides, like the officer strip: two identical
 * halves side by side slide left by exactly one half and start over, so the jump is invisible.
 * Each half must be wider than the screen, so short lists repeat inside it. `stillMinWidth`
 * finds the width from which the row sits still; the component turns it into a media query, so
 * the page never loads gliding and then snaps still.
 */

/** Height ∝ aspect^OPTICAL_EXPONENT. -0.5 would give every logo the same area; -0.4 lets
 *  wide wordmarks keep a little more, since their letters are thin next to a solid mark. */
export const OPTICAL_EXPONENT = -0.4;

/** No logo gets wider than this many base sizes, however wide its artwork is. */
export const MAX_LOGO_UNITS = 3;

/** A size that grows with the viewport like CSS `clamp(min, offset + vw, max)`, in px
 *  (`vw` is the percentage of the viewport width). */
export type FluidSize = { min: number; offset: number; vw: number; max: number };

/** The strip's base logo size, `--partner-logo` in app/globals.css (a test keeps them equal). */
export const STRIP_LOGO: FluidSize = { min: 64, offset: 48, vw: 1.5, max: 80 };
/** Space between strip logos, `--partner-gap` in app/globals.css (a test keeps them equal). */
export const STRIP_GAP: FluidSize = { min: 56, offset: 32, vw: 6, max: 112 };
/** The page margin, `--gutter` in app/globals.css. */
export const GUTTER: FluidSize = { min: 16, offset: 0, vw: 4, max: 48 };

/** The site container's widest content width (px), from `.site-container`. */
const CONTAINER_MAX = 1280;
/** A desktop scrollbar (px): media queries count it, the page container doesn't get it. */
const SCROLLBAR = 17;
/** The still row needs this many spare gaps of room (one at each end), or it looks crammed
 *  and glides instead. */
const STILL_SLACK_GAPS = 2;
/** Narrowest and widest viewports considered (px). Every fluid size above stops growing well
 *  before the widest, and the glide must cover screens that wide if the logos never sit still. */
const MIN_VIEWPORT = 300;
const MAX_VIEWPORT = 3840;

/** Speed: each logo takes this long to slide past, whatever the list size. */
export const SECONDS_PER_LOGO = 4.5;

/** The size in px at a viewport width, as the browser computes the matching `clamp()`. */
export function fluid(size: FluidSize, viewport: number): number {
  return Math.min(size.max, Math.max(size.min, size.offset + (size.vw / 100) * viewport));
}

/** The matching CSS, for example `clamp(3.5rem, 2.5rem + 2vw, 5rem)` (1rem = 16px). */
export function fluidCss(size: FluidSize): string {
  const rem = (px: number) => `${Number((px / 16).toFixed(4))}rem`;
  const middle = size.offset ? `${rem(size.offset)} + ${size.vw}vw` : `${size.vw}vw`;
  return `clamp(${rem(size.min)}, ${middle}, ${rem(size.max)})`;
}

/**
 * A logo's width in base sizes, from its artwork's width and height and an optional `scale`
 * for fine tuning by eye. A logo with no usable size counts as a 2:1 wordmark.
 */
export function logoUnits({ width, height, scale = 1 }: { width: number; height: number; scale?: number }): number {
  const aspect = width > 0 && height > 0 ? width / height : 2;
  return Math.min(MAX_LOGO_UNITS, aspect ** (1 + OPTICAL_EXPONENT) * scale);
}

/** Width of the page container's content at a viewport width (px). */
function containerWidth(viewport: number): number {
  return Math.min(CONTAINER_MAX, viewport - SCROLLBAR - 2 * fluid(GUTTER, viewport));
}

/** Whether the still row, plus its spare room, fits in the page container. */
function stillRowFits(units: number[], viewport: number): boolean {
  const logos = units.reduce((sum, unit) => sum + unit, 0) * fluid(STRIP_LOGO, viewport);
  const gaps = (units.length - 1 + STILL_SLACK_GAPS) * fluid(STRIP_GAP, viewport);
  return logos + gaps <= containerWidth(viewport);
}

/**
 * The viewport width (px) from which the logos sit still in one centred row, or null if they
 * never fit. The row has to fit at every width above it too, so the search runs down from the
 * widest screen and stops at the first width where it doesn't.
 */
export function stillMinWidth(units: number[]): number | null {
  if (units.length === 0 || !stillRowFits(units, MAX_VIEWPORT)) return null;
  let width = MAX_VIEWPORT;
  while (width > MIN_VIEWPORT && stillRowFits(units, width - 1)) width--;
  return width;
}

/** One full set of gliding logos at a viewport width (px): each logo plus the gap after it. */
function setWidth(units: number[], viewport: number): number {
  const logos = units.reduce((sum, unit) => sum + unit, 0) * fluid(STRIP_LOGO, viewport);
  return logos + units.length * fluid(STRIP_GAP, viewport);
}

/**
 * How many times the list repeats inside one half of the gliding strip, so a half is wider than
 * the screen at every width where the strip glides.
 */
export function stripRepeats(units: number[]): number {
  if (units.length === 0) return 0;
  const still = stillMinWidth(units);
  const widest = still === null ? MAX_VIEWPORT : still - 1;
  let repeats = 1;
  for (let viewport = MIN_VIEWPORT; viewport <= widest; viewport++) {
    repeats = Math.max(repeats, Math.ceil(viewport / setWidth(units, viewport)));
  }
  return repeats;
}

/** Seconds for one full loop (one half sliding past). */
export function stripDuration(units: number[]): number {
  return stripRepeats(units) * units.length * SECONDS_PER_LOGO;
}
