// Post-build step: gives every exported page a script policy that allows only the site's own
// script files and that page's exact inline scripts (by SHA-256 hash). Vinext inlines its
// bootstrap scripts, so a plain `script-src 'self'` would break the site; hashing them keeps it
// working while any injected script is refused.
//
// The policy is a <meta> tag, so it also applies where response headers can't be set (GitHub
// Pages). The web server's Content-Security-Policy header (deploy/web/Caddyfile) covers the
// other directives. Browsers enforce both, so a script must pass each one.
//
// Usage: node scripts/csp.mjs [dir]   (default dist/client; runs after `vinext build`)
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const MARKER = 'data-script-policy';

/** The inline-script hashes in one HTML document, as CSP sources. */
export function inlineScriptHashes(html) {
  const hashes = new Set();
  for (const match of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)) {
    if (/\bsrc\s*=/i.test(match[1])) continue;
    // JSON data blocks are never executed, so they need no hash.
    if (/\btype\s*=\s*["']?application\/(ld\+)?json/i.test(match[1])) continue;
    hashes.add(`'sha256-${createHash('sha256').update(match[2], 'utf8').digest('base64')}'`);
  }
  return [...hashes];
}

/** Returns the document with its script policy added (or replaced, so the step can run twice). */
export function addScriptPolicy(html) {
  const cleaned = html.replace(new RegExp(`<meta [^>]*${MARKER}[^>]*>`, 'g'), '');
  const policy = ["script-src 'self'", ...inlineScriptHashes(cleaned)].join(' ') + "; object-src 'none'; base-uri 'self'";
  const meta = `<meta http-equiv="Content-Security-Policy" ${MARKER}="" content="${policy}">`;
  // It must come before the first script, so it goes straight after <head>.
  if (!/<head\b[^>]*>/i.test(cleaned)) throw new Error('No <head> to put the script policy in.');
  return cleaned.replace(/<head\b[^>]*>/i, (head) => `${head}${meta}`);
}

function htmlFiles(dir) {
  return readdirSync(dir).flatMap((name) => {
    const file = path.join(dir, name);
    if (statSync(file).isDirectory()) return htmlFiles(file);
    return name.endsWith('.html') ? [file] : [];
  });
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const dir = path.resolve(process.argv[2] ?? 'dist/client');
  const files = htmlFiles(dir);
  for (const file of files) writeFileSync(file, addScriptPolicy(readFileSync(file, 'utf8')));
  console.log(`Added a script policy to ${files.length} pages in ${path.relative(process.cwd(), dir) || '.'}.`);
}
