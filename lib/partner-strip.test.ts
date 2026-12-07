import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

import {
  GUTTER,
  MAX_LOGO_UNITS,
  SECONDS_PER_LOGO,
  STRIP_GAP,
  STRIP_LOGO,
  fluid,
  fluidCss,
  logoUnits,
  stillMinWidth,
  stripDuration,
  stripRepeats,
} from './partner-strip';

// This year's partners, as in lib/chapter-content.ts: the SVGs' own width and height, and the
// scale tuned by eye.
const texasInstruments = logoUnits({ width: 744, height: 275, scale: 1.1 });
const nvidia = logoUnits({ width: 656, height: 120, scale: 0.85 });
const chevron = logoUnits({ width: 340, height: 380 });
const thisYear = [texasInstruments, nvidia, chevron];

/** Height in base sizes, from the width in base sizes. */
const heightOf = (units: number, width: number, height: number) => units / (width / height);

describe('logoUnits', () => {
  it('gives a square logo exactly the base size', () => {
    expect(logoUnits({ width: 100, height: 100 })).toBe(1);
  });

  it('makes wide logos wider but shorter than square ones', () => {
    const wide = logoUnits({ width: 656, height: 120 });
    const square = logoUnits({ width: 340, height: 380 });
    expect(wide).toBeGreaterThan(square);
    expect(heightOf(wide, 656, 120)).toBeLessThan(heightOf(square, 340, 380));
  });

  it('keeps NVIDIA’s wordmark from outweighing Chevron’s mark', () => {
    const nvidiaArea = nvidia * heightOf(nvidia, 656, 120);
    const chevronArea = chevron * heightOf(chevron, 340, 380);
    expect(nvidiaArea).toBeLessThanOrEqual(chevronArea * 1.05);
  });

  it('applies the per-logo scale', () => {
    expect(logoUnits({ width: 200, height: 100, scale: 0.5 })).toBeCloseTo(logoUnits({ width: 200, height: 100 }) / 2);
  });

  it('caps very wide logos', () => {
    expect(logoUnits({ width: 2000, height: 100 })).toBe(MAX_LOGO_UNITS);
  });

  it('falls back to a 2:1 wordmark when the size is missing', () => {
    expect(logoUnits({ width: 0, height: 0 })).toBe(logoUnits({ width: 2, height: 1 }));
    expect(logoUnits({ width: Number.NaN, height: 10 })).toBe(logoUnits({ width: 2, height: 1 }));
  });
});

describe('fluid sizes', () => {
  it('clamps like CSS clamp()', () => {
    expect(fluid(STRIP_GAP, 320)).toBe(STRIP_GAP.min);
    expect(fluid(STRIP_GAP, 1000)).toBe(32 + 60);
    expect(fluid(STRIP_GAP, 3000)).toBe(STRIP_GAP.max);
  });

  it('writes the matching CSS', () => {
    expect(fluidCss(STRIP_GAP)).toBe('clamp(3.5rem, 2rem + 6vw, 7rem)');
    expect(fluidCss(GUTTER)).toBe('clamp(1rem, 4vw, 3rem)');
  });

  it('matches the custom properties in app/globals.css', () => {
    // The still breakpoint is computed from these numbers, so the CSS must use the same ones.
    const css = readFileSync(new URL('../app/globals.css', import.meta.url), 'utf8');
    expect(css).toContain(`--partner-logo: ${fluidCss(STRIP_LOGO)};`);
    expect(css).toContain(`--partner-gap: ${fluidCss(STRIP_GAP)};`);
    expect(css).toContain(`--gutter: ${fluidCss(GUTTER)};`);
  });
});

describe('stillMinWidth', () => {
  it('glides this year’s three logos on phones and holds them still from tablet width', () => {
    expect(stillMinWidth(thisYear)).toBe(712);
  });

  it('only goes still where the row and a gap at each end fit in the page container', () => {
    const still = stillMinWidth(thisYear)!;
    const room = (viewport: number) => {
      const container = Math.min(1280, viewport - 17 - 2 * fluid(GUTTER, viewport));
      const row = 5.2894 * fluid(STRIP_LOGO, viewport) + 4 * fluid(STRIP_GAP, viewport);
      return container - row;
    };
    expect(room(still)).toBeGreaterThanOrEqual(0);
    expect(room(still - 1)).toBeLessThan(0);
    for (const viewport of [768, 1024, 1440, 1920, 2560]) expect(room(viewport)).toBeGreaterThan(0);
  });

  it('keeps gliding when there are too many logos to sit still', () => {
    expect(stillMinWidth(Array(12).fill(2))).toBeNull();
  });

  it('is null for an empty list', () => {
    expect(stillMinWidth([])).toBeNull();
  });
});

describe('stripRepeats', () => {
  it('makes each half wider than the screen at every width where the strip glides', () => {
    for (const units of [thisYear, [chevron], [nvidia, chevron], Array(12).fill(2), Array(30).fill(1)]) {
      const repeats = stripRepeats(units);
      const widest = (stillMinWidth(units) ?? 3841) - 1;
      for (let viewport = 300; viewport <= widest; viewport += 7) {
        const set = units.reduce((sum, unit) => sum + unit, 0) * fluid(STRIP_LOGO, viewport) + units.length * fluid(STRIP_GAP, viewport);
        expect(repeats * set).toBeGreaterThanOrEqual(viewport);
      }
    }
  });

  it('repeats this year’s short list twice per half', () => {
    expect(stripRepeats(thisYear)).toBe(2);
  });

  it('does not repeat a list that already fills the widest screen', () => {
    expect(stripRepeats(Array(30).fill(2))).toBe(1);
  });

  it('is zero for an empty list', () => {
    expect(stripRepeats([])).toBe(0);
  });
});

describe('stripDuration', () => {
  it('keeps the same time per logo', () => {
    expect(stripDuration(thisYear)).toBe(2 * 3 * SECONDS_PER_LOGO);
    expect(stripDuration(Array(30).fill(2))).toBe(30 * SECONDS_PER_LOGO);
  });
});
