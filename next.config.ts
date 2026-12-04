import type { NextConfig } from 'next';

// Cloudflare serves the site from the domain root, so there is no base path. SITE_BASE_PATH
// (for example `/sooner-ieee`) is only for hosting the export below a subfolder; nothing uses it
// now. Don't derive it from CI variables: the Cloudflare deploy runs in GitHub Actions too.
const siteBasePath = process.env.SITE_BASE_PATH ?? '';

const nextConfig: NextConfig = {
  // The site is static files. Vinext uses this setting to prerender the App Router routes into
  // HTML during the build.
  output: 'export',
  // Assets need the base path as a prefix when the site lives below the domain root.
  assetPrefix: siteBasePath,
  // Client-rendered navigation (including the mobile sheet) needs the same base path as the
  // exported HTML. NEXT_PUBLIC_API_URL points at the Railway API (server/). Locally it comes from
  // .env.local; for deploys, scripts/deploy-cloudflare.mjs sets the production address.
  env: {
    NEXT_PUBLIC_SITE_BASE_PATH: siteBasePath,
    NEXT_PUBLIC_API_URL: process.env.NEXT_PUBLIC_API_URL ?? '',
  },
};

export default nextConfig;
