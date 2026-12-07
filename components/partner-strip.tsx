'use client';

import { Pause, Play } from 'lucide-react';
import { useState } from 'react';

import { PartnerLogo } from '@/components/partner-grid';
import type { Partner } from '@/lib/chapter-content';
import { logoUnits, stillMinWidth, stripDuration, stripRepeats } from '@/lib/partner-strip';

/**
 * The still layout, as a media query built from the logos' sizes: from `minWidth` up, every
 * logo sits in one centred row inside the page container, and the loop copies, the edge fade
 * and the Pause button disappear. CSS, not JS, so the page never loads gliding and then snaps
 * still. (If a larger text size ever makes the row too wide, it wraps instead of overflowing.)
 */
function stillCss(minWidth: number) {
  return `@media (min-width: ${minWidth}px) {
  .partner-strip .partner-strip-viewport { width: min(100% - 2 * var(--gutter), 1280px); margin-inline: auto; padding-inline: 0; overflow: visible; -webkit-mask-image: none; mask-image: none; }
  .partner-strip .partner-strip-track { width: auto; animation: none; transform: none; }
  .partner-strip .partner-strip-list { flex: 1; flex-wrap: wrap; justify-content: center; gap: 1.5rem var(--partner-gap); }
  .partner-strip .partner-strip-item { margin-inline-end: 0; }
  .partner-strip .partner-strip-clones, .partner-strip .partner-strip-controls { display: none; }
}`;
}

/**
 * Partner logos for the home page. When they all fit they sit still in one centred row (see
 * stillMinWidth). Narrower, they glide right to left in an endless loop that pauses on hover,
 * on keyboard focus and with its Pause button. With reduced motion they hold still and scroll
 * sideways instead (see globals.css → partners).
 */
export function PartnerStrip({ partners }: { partners: Partner[] }) {
  const [paused, setPaused] = useState(false);
  const units = partners.map(logoUnits);
  const repeats = stripRepeats(units);
  if (repeats === 0) return null;
  const still = stillMinWidth(units);

  // The first pass is the real list. Every other copy only fills the loop, so it is hidden
  // from screen readers and kept out of the tab order.
  const clones = Array.from({ length: repeats * 2 - 1 }, (_, pass) =>
    partners.map((partner) => (
      <div className="partner-strip-item" key={`${pass}-${partner.name}`}>
        <PartnerLogo partner={partner} alt="" />
      </div>
    )),
  );

  return (
    <div className="partner-strip" data-paused={paused ? '' : undefined}>
      {still !== null && <style>{stillCss(still)}</style>}
      <div className="partner-strip-viewport" data-reveal>
        <div
          className="partner-strip-track"
          style={{ '--partner-strip-duration': `${stripDuration(units)}s` } as React.CSSProperties}
        >
          <ul className="partner-strip-list" aria-label="Current partners">
            {partners.map((partner) => (
              <li className="partner-strip-item" key={partner.name}>
                <a href={partner.href} target="_blank" rel="noreferrer">
                  <PartnerLogo partner={partner} alt={partner.name} />
                </a>
              </li>
            ))}
          </ul>
          <div className="partner-strip-clones" aria-hidden="true" inert>
            {clones}
          </div>
        </div>
      </div>
      <div className="site-container partner-strip-controls">
        <button
          type="button"
          className="partner-strip-toggle"
          aria-label={paused ? 'Play the partner logos' : 'Pause the partner logos'}
          onClick={() => setPaused((value) => !value)}
        >
          {paused ? <Play aria-hidden="true" /> : <Pause aria-hidden="true" />}
          {paused ? 'Play' : 'Pause'}
        </button>
      </div>
    </div>
  );
}
