// Builds the site against the production API and deploys it to Cloudflare (deploy/cloudflare/).
// Locally, run `npx wrangler login` once first; CI uses CLOUDFLARE_API_TOKEN instead.
// The API address is public, not a secret. Override it with NEXT_PUBLIC_API_URL if the API moves.
import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

const api = process.env.NEXT_PUBLIC_API_URL || 'https://ieee-sooners-api-production.up.railway.app';
const env = { ...process.env, NEXT_PUBLIC_API_URL: api };
const run = (cmd, args) => execFileSync(cmd, args, { stdio: 'inherit', env });

// The calendar is fetched at build time (4 s timeout). If Google is slow, the Events page builds
// with "The calendar is temporarily unavailable" and no dates. Rebuild once, then refuse.
const calendarLoaded = () => {
  const events = readFileSync('dist/client/events.html', 'utf8');
  return events.includes('class="event-row') || events.includes('New dates are being finalized');
};
run('npm', ['run', 'build']);
if (!calendarLoaded()) {
  console.warn('The calendar feed did not load during the build. Rebuilding once.');
  run('npm', ['run', 'build']);
  if (!calendarLoaded()) {
    console.error('The calendar feed still did not load, so the Events page would be empty. Not deploying.');
    process.exit(1);
  }
}
// A process variable beats .env.local, but check the bundles anyway: a site built against
// localhost would load with every post, form and admin page broken.
const scripts = readdirSync('dist/client', { recursive: true })
  .filter((file) => String(file).endsWith('.js'))
  .map((file) => readFileSync(path.join('dist/client', String(file)), 'utf8'));
if (!scripts.some((code) => code.includes(api)) || scripts.some((code) => /https?:\/\/(localhost|127\.0\.0\.1):\d+/.test(code))) {
  console.error(`The build doesn't point at ${api}. Not deploying.`);
  process.exit(1);
}
// Cloudflare serves from the domain root. A build with a base path (SITE_BASE_PATH) would load
// with no styles or scripts.
if (!readFileSync('dist/client/index.html', 'utf8').includes('src="/_next/')) {
  console.error('The build loads its scripts from below a base path, but the site is served from the domain root. Unset SITE_BASE_PATH. Not deploying.');
  process.exit(1);
}
run('node', ['scripts/cloudflare-headers.mjs', api]);
run('npx', ['wrangler', 'deploy', '--config', 'deploy/cloudflare/wrangler.jsonc', ...process.argv.slice(2)]);
