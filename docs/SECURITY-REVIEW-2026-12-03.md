# Public repository security review (2026-12-03)

The question: is it safe for this repository to be public? Yes. The answer and the cleanup that followed are below.

## What was checked

- Every tracked file, for API keys, tokens, private keys, password hashes, SMTP or mail-relay secrets, and database files.
- The full Git history (33 commits on all branches), for the same patterns and for any sensitive file that was ever added (`.env`, `*.pem`, `*.sqlite`, backups, credentials).
- `.gitignore` coverage for local secrets and data.
- GitHub settings: secret scanning, push protection, Dependabot, branch protection, Actions permissions, fork pull request approval, and Pages.
- The GitHub Actions workflows, for how they use secrets and what can trigger them.
- Every open code-scanning (CodeQL) and Dependabot alert.

## Findings

No secrets are in the repository or its history.

- `.gitignore` excludes `.env*` (except `.env.example`), `*.pem`, `*.sqlite*`, `backups/` and Playwright output. `server/.env.example` holds only placeholders.
- The only password-hash text in the history is in setup instructions (`scrypt-v2$…`), not a real hash.
- Every email address in the repository is a public chapter address (`ieee@ou.edu`, `ieee.sooner@gmail.com`) or a test fixture.
- Real secrets live outside Git: Railway variables, Cloudflare, and GitHub Actions secrets (`CLOUDFLARE_API_TOKEN`).
- GitHub protections are on: secret scanning, push protection, Dependabot security updates, and required `website` and `api` checks on `main`.
- Workflows default to read-only permissions and pin actions to commit SHAs. Fork pull requests from first-time contributors need approval before they run. The deploy workflow runs only after CI passes on a push to `main` (or a manual run), so a pull request cannot reach the Cloudflare token.

## Alerts and what was done

| Alert | Verdict | Action |
| --- | --- | --- |
| CodeQL `js/clear-text-logging`, `server/src/index.ts` | False positive: logs only the bootstrap owner's username | Dismissed with a reason |
| CodeQL `js/bad-tag-filter`, `scripts/csp.mjs` | False positive: a build-time script that hashes the site's own HTML for the CSP, not a sanitizer | Dismissed with a reason |
| CodeQL `js/incomplete-url-substring-sanitization`, `scripts/deploy-cloudflare.mjs` | False positive: a pre-deploy check that the bundles contain the production API URL | Dismissed with a reason |
| CodeQL `js/double-escaping`, `lib/calendar.ts` | Real but harmless: `&amp;lt;` decoded all the way to `<`. Output is rendered as React text, so it was a display bug, not XSS | Fixed: `&amp;` is now decoded last. Test added in `lib/calendar.test.ts` |
| Dependabot `image-size` ≤ 2.0.2 (two denial-of-service advisories) | Low risk: used only at build time on the site's own images | Fixed: npm `overrides` pins `image-size` to `^2.0.3` (resolves to 2.3.0) |
| Dependabot `satori` < 0.33.5 (SVG escaping) | Not used: comes in through `vinext` → `@vercel/og` for OG image generation, which this site doesn't use | Dismissed as "not used". The patched version is a major jump that `@vercel/og` 0.8.6 doesn't support |

## Other changes

- GitHub Pages is turned off. The site is served only by Cloudflare at https://ieeesooners.org, and the old `liamhoweth.github.io/sooner-ieee` copy is gone (GitHub's CDN may serve it for a few more minutes after shutdown).

## Verification

- `npm run build`: passes; the script policy is added to all 11 pages.
- `npx vitest run`: 9 files, 91 tests pass (including the new calendar test).
- `npx tsc --noEmit`: passes.

## Still open

- `npm audit` reports 3 moderate advisories in `vinext` 1.0.0-beta.5. Fixing them needs `vinext` 1.4+, which needs React 19.3. That is a separate upgrade.

## Keeping it safe while public

- Never commit a real value. Put it in Railway variables, Cloudflare, or GitHub Actions secrets, and keep `.env.example` to placeholders.
- If a secret is ever pushed, rotate it first. Removing it from Git doesn't help once it's public.
- Keep secret scanning, push protection, and branch protection on.
