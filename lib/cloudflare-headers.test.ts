import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

import { partnershipPacket } from './partnership-packet';
import { headersFile, PACKET_PATH } from '../scripts/cloudflare-headers.mjs';

const API = 'https://api.ieeesooners.org';

/** Splits a _headers file into { pattern: { header: value } }. A `! Name` (detach) line maps to '!'. */
function parseHeaders(text: string) {
  const rules: Record<string, Record<string, string>> = {};
  let current: Record<string, string> | undefined;
  for (const line of text.split('\n')) {
    if (line.trim() === '') continue;
    if (!/^\s/.test(line)) {
      current = rules[line] = {};
      continue;
    }
    const detach = /^\s+! (\S+)$/.exec(line);
    if (detach) {
      current![detach[1]] = '!';
      continue;
    }
    const sep = line.indexOf(':');
    current![line.slice(0, sep).trim()] = line.slice(sep + 1).trim();
  }
  return rules;
}

function directives(csp: string) {
  return new Map(
    csp.split(';').map((part) => {
      const [name, ...sources] = part.trim().split(/\s+/);
      return [name, sources] as const;
    }),
  );
}

/** Removes `//` line comments from JSONC, leaving `//` inside strings (e.g. URLs) alone. */
function stripLineComments(source: string) {
  let out = '';
  let inString = false;
  for (let i = 0; i < source.length; i++) {
    const ch = source[i];
    if (inString) {
      out += ch;
      if (ch === '\\') out += source[++i] ?? '';
      else if (ch === '"') inString = false;
    } else if (ch === '"') {
      inString = true;
      out += ch;
    } else if (ch === '/' && source[i + 1] === '/') {
      while (i < source.length && source[i] !== '\n') i++;
      out += '\n';
    } else {
      out += ch;
    }
  }
  return out;
}

describe('Cloudflare _headers file', () => {
  it('normalizes the API origin and uses it in img-src, connect-src and media-src', () => {
    for (const input of [API, `${API}/`, `${API}/v1/posts?x=1`]) {
      const csp = parseHeaders(headersFile(input))['/*']['Content-Security-Policy'];
      const d = directives(csp);
      for (const name of ['img-src', 'connect-src', 'media-src']) {
        expect(d.get(name)).toContain(API);
      }
      expect(csp).not.toContain('/v1');
      expect(csp).not.toContain(`${API}/`);
    }
    expect(headersFile(API)).not.toContain('localhost');
  });

  it('locks down framing, plugins and the base URL, and allows only the known embeds', () => {
    const d = directives(parseHeaders(headersFile(API))['/*']['Content-Security-Policy']);
    expect(d.get('frame-ancestors')).toEqual(["'self'"]);
    expect(d.get('object-src')).toEqual(["'none'"]);
    expect(d.get('base-uri')).toEqual(["'self'"]);
    expect(d.get('frame-src')).toEqual([
      'https://calendar.google.com',
      'https://www.youtube-nocookie.com',
      'https://player.vimeo.com',
    ]);
  });

  it('sends the security headers with every file', () => {
    const all = parseHeaders(headersFile(API))['/*'];
    expect(all['Strict-Transport-Security']).toMatch(/^max-age=\d+/);
    expect(all['X-Content-Type-Options']).toBe('nosniff');
    expect(all['X-Frame-Options']).toBe('SAMEORIGIN');
    expect(all['Permissions-Policy']).toContain('camera=()');
    expect(all['Cross-Origin-Opener-Policy']).toBe('same-origin');
  });

  it('caches hashed build output for a year', () => {
    const rules = parseHeaders(headersFile(API));
    expect(rules['/_next/static/*']).toEqual({ 'Cache-Control': 'public, max-age=31536000, immutable' });
  });

  it('lets the partnership packet open in built-in PDF viewers', () => {
    expect(PACKET_PATH).toBe(partnershipPacket.href);
    expect(parseHeaders(headersFile(API))[PACKET_PATH]).toEqual({ 'Content-Security-Policy': '!' });
  });

  it('is valid _headers syntax within the line limit', () => {
    const lines = headersFile(API).split('\n');
    for (const line of lines) {
      if (line.trim() === '') continue;
      expect(line, line).toMatch(/^(\/\S*|\s+[A-Za-z0-9-]+: \S.*|\s+! [A-Za-z0-9-]+)$/);
      expect(line.length).toBeLessThanOrEqual(2000);
    }
    expect(Object.keys(parseHeaders(headersFile(API)))).toEqual(['/*', '/_next/static/*', PACKET_PATH]);
  });

  it('rejects an invalid origin', () => {
    expect(() => headersFile('not a url')).toThrow();
    expect(() => headersFile('')).toThrow();
  });
});

describe('wrangler.jsonc', () => {
  const file = new URL('../deploy/cloudflare/wrangler.jsonc', import.meta.url);
  const config = JSON.parse(stripLineComments(readFileSync(file, 'utf8')));

  it('keeps // inside strings when stripping comments', () => {
    expect(JSON.parse(stripLineComments('{"u": "https://x.org" // note\n}'))).toEqual({ u: 'https://x.org' });
  });

  it('serves the static build with the custom 404 page', () => {
    expect(config.assets.directory).toBe('../../dist/client');
    expect(config.assets.not_found_handling).toBe('404-page');
  });

  it('routes both custom domains to the Worker', () => {
    expect(config.routes).toEqual(
      expect.arrayContaining([
        { pattern: 'ieeesooners.org', custom_domain: true },
        { pattern: 'www.ieeesooners.org', custom_domain: true },
      ]),
    );
  });
});
