import { ArrowUpRight } from 'lucide-react';

import type { Partner } from '@/lib/chapter-content';
import { logoUnits } from '@/lib/partner-strip';

/**
 * One partner logo in full colour, sized optically: its width is `--logo-w` base sizes (see
 * lib/partner-strip.ts), and the CSS supplies the base size. Shared with PartnerStrip.
 */
export function PartnerLogo({ partner, alt, lazy }: { partner: Partner; alt: string; lazy?: boolean }) {
  return (
    <img
      className="partner-logo"
      src={partner.logo}
      alt={alt}
      width={partner.width}
      height={partner.height}
      loading={lazy ? 'lazy' : undefined}
      decoding="async"
      style={{ '--logo-w': logoUnits(partner).toFixed(4) } as React.CSSProperties}
    />
  );
}

/** "ti.com" from "https://www.ti.com/…", shown under each logo so visitors know where it goes. */
function siteName(href: string) {
  try {
    return new URL(href).hostname.replace(/^www\./, '');
  } catch {
    return href;
  }
}

/**
 * The Partners page's logo wall: a calm, still grid of white cells, one per partner, each linking
 * to the company's site. One column on phones, then up to three or four in a row; an unfinished
 * last row is centred (globals.css → partners).
 */
export function PartnerGrid({ partners }: { partners: Partner[] }) {
  if (partners.length === 0) return null;
  return (
    <ul
      className="partner-grid"
      aria-label="Current partners"
      style={{ '--partner-count': partners.length } as React.CSSProperties}
      data-reveal
    >
      {partners.map((partner) => (
        <li key={partner.name}>
          <a className="partner-grid-link" href={partner.href} target="_blank" rel="noreferrer">
            <span className="partner-grid-logo">
              <PartnerLogo partner={partner} alt={partner.name} lazy />
            </span>
            <span className="partner-grid-site">
              {siteName(partner.href)}
              <ArrowUpRight aria-hidden="true" />
            </span>
          </a>
        </li>
      ))}
    </ul>
  );
}
