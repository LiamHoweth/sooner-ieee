import { describe, expect, it } from 'vitest';

import { addScriptPolicy, inlineScriptHashes } from '../scripts/csp.mjs';

const page = '<!doctype html><html><head><meta charset="utf-8"><script src="/_next/a.js"></script><script>boot()</script></head><body><script type="application/json">{}</script></body></html>';

describe('build-time script policy', () => {
  it('hashes inline scripts only', () => {
    // sha256("boot()"), base64.
    expect(inlineScriptHashes(page)).toEqual(["'sha256-MeZS89WlF0u+o0hCvHTBt4q1WHU+U+sJKgbdRUc36mY='"]);
  });

  it('puts the policy first in <head> and can run twice', () => {
    const once = addScriptPolicy(page);
    expect(once.startsWith('<!doctype html><html><head><meta http-equiv="Content-Security-Policy"')).toBe(true);
    expect(once).toContain("script-src 'self' 'sha256-");
    expect(addScriptPolicy(once)).toBe(once);
  });
});
