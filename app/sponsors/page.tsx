import type { Metadata } from 'next';
import { ArrowRight } from 'lucide-react';

import { ClientRedirect } from '@/components/client-redirect';
import { sitePath } from '@/lib/site-path';

export const dynamic = 'force-static';

export const metadata: Metadata = {
  title: 'Sponsors is now Partners',
  description: 'The IEEE Sooners Sponsors page is now the Partners page.',
  robots: { index: false },
};

// Old /sponsors links land here (Cloudflare redirects them first: public/_redirects); the page
// is now /partners. Section links keep working: #why, #paths and #apply have the same ids there.
export default function SponsorsPage() {
  const partners = sitePath('/partners');

  return (
    <main id="main-content" className="not-found">
      <ClientRedirect href={partners} />
      <div className="site-container section-pad">
        <div className="not-found-copy">
          <h1>Sponsors is now Partners</h1>
          <p>We work with companies in more ways than sponsorship, so the page has a new name and address.</p>
          <nav className="not-found-links" aria-label="New location">
            <a href={partners}>
              Go to Partners
              <ArrowRight aria-hidden="true" />
            </a>
          </nav>
        </div>
      </div>
    </main>
  );
}
