'use client';

import { useEffect } from 'react';

/**
 * Sends visitors from a page that moved (old /posts and /sponsors links) to its new address,
 * without leaving the old one in the history. Keeps the `#section` of the old link, so
 * /sponsors#apply lands on /partners#apply. Cloudflare redirects these paths before the page
 * loads (public/_redirects); this is the fallback for anywhere that doesn't.
 */
export function ClientRedirect({ href }: { href: string }) {
  useEffect(() => {
    const hash = href.includes('#') ? '' : window.location.hash;
    window.location.replace(href + hash);
  }, [href]);

  return null;
}
