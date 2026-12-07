// Writes dist/client/_headers: the security headers Cloudflare serves with every file.
// The per-page <meta> script policy (scripts/csp.mjs) narrows scripts further; browsers apply
// both. Usage: node scripts/cloudflare-headers.mjs <api-origin> [dist/client]
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

/**
 * The partnership packet (`partnershipPacket.href` in lib/partnership-packet.ts; a test keeps them
 * equal). It opens in the browser's own PDF viewer, and Safari, like some Chrome versions, refuses to
 * show a PDF whose own response carries `object-src 'none'`. So the PDF keeps every other header but
 * drops the page CSP, which has nothing to protect in a static PDF.
 */
export const PACKET_PATH = '/ieee-sooners-partnership-packet-2026-27.pdf';

export function headersFile(apiOrigin) {
  const api = new URL(apiOrigin).origin;
  const csp = [
    "default-src 'self'",
    // 'unsafe-inline' only matters to browsers that ignore the per-page meta policy.
    "script-src 'self' 'unsafe-inline'",
    "style-src 'self' 'unsafe-inline'",
    `img-src 'self' data: blob: ${api}`,
    "font-src 'self' data:",
    `connect-src 'self' ${api}`,
    `media-src 'self' ${api}`,
    // Google Calendar embed and the YouTube/Vimeo players that posts can include.
    'frame-src https://calendar.google.com https://www.youtube-nocookie.com https://player.vimeo.com',
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'self'",
    'upgrade-insecure-requests',
  ].join('; ');
  return `/*
  X-Content-Type-Options: nosniff
  Referrer-Policy: strict-origin-when-cross-origin
  X-Frame-Options: SAMEORIGIN
  Strict-Transport-Security: max-age=31536000; includeSubDomains
  Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=(), usb=()
  Cross-Origin-Opener-Policy: same-origin
  Content-Security-Policy: ${csp}

/_next/static/*
  Cache-Control: public, max-age=31536000, immutable

${PACKET_PATH}
  ! Content-Security-Policy
`;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const [api, dir = 'dist/client'] = process.argv.slice(2);
  if (!api) {
    console.error('Usage: node scripts/cloudflare-headers.mjs <api-origin> [dist/client]');
    process.exit(1);
  }
  writeFileSync(path.join(dir, '_headers'), headersFile(api));
  console.log(`Wrote ${path.join(dir, '_headers')}`);
}
