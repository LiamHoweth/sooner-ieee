# IEEE Sooners website

The website of the IEEE Student Branch at the University of Oklahoma: news, events, projects,
partnerships, a contact form, and an officer-only admin area.

**Future webmaster: start with [FOR-FUTURE-WEBMASTER.md](FOR-FUTURE-WEBMASTER.md), then [docs/HANDOFF.md](docs/HANDOFF.md).**

| Piece | Where it lives | What it does |
|---|---|---|
| Website | `app/`, `components/`, `lib/` → Cloudflare (`ieee-sooners-web`, config in `deploy/cloudflare/`): https://ieeesooners.org | Static site built with Vinext (Next.js-style React). Deploys after CI passes on `main`. |
| API | `server/` → Railway: https://ieee-sooners-api-production.up.railway.app | Node service with SQLite on a Railway volume. Stores posts, images, admin accounts, partnership inquiries and contact messages. Railway hosts only the API. |
| Events | Public Google Calendar `ieee.sooner@gmail.com` | Pulled in at build time and embedded on the Events page. |

## Docs

- [FOR-FUTURE-WEBMASTER.md](FOR-FUTURE-WEBMASTER.md): how the site came to be, how to keep it going, and rules for AI coding agents
- [docs/HANDOFF.md](docs/HANDOFF.md): accounts, passing the site to the next webmaster, and the yearly checklist
- [docs/BACKEND.md](docs/BACKEND.md): the API on Railway, the website on Cloudflare, environment variables, email, backups and restores
- [docs/OFFICER-GUIDE.md](docs/OFFICER-GUIDE.md): for officers who write posts and answer the Inbox
- [docs/UNKNOWNS.md](docs/UNKNOWNS.md): open questions and setup steps still to do
- [DESIGN.md](DESIGN.md): colours, type, layout patterns, logos and photo rules
- [AGENT_NOTES.md](AGENT_NOTES.md): gotchas for AI coding assistants (and humans)

## Run it on your computer

You need Node 22.13 or newer.

```bash
npm install
cd server && npm install && cp .env.example .env && cd ..
```

Create the first local owner account: run `npm run hash-password` inside `server/`, then put the
username, email and the printed hash into `server/.env` as the `BOOTSTRAP_OWNER_*` values.

```bash
cd server && npm run dev
```

In a second terminal, point the site at the local API and start it:

```bash
echo "NEXT_PUBLIC_API_URL=http://localhost:8080" > .env.local
npm run dev -- --port 4317
```

Open http://localhost:4317 for the site and http://localhost:4317/admin for the admin area.

## Deploy

The website deploys to Cloudflare after CI passes on `main`, once the repo has the
`CLOUDFLARE_API_TOKEN` secret. To deploy by hand: `npx wrangler login` once, then `npm run deploy`.
The API redeploys on Railway when a push to `main` changes `server/**`. Details:
[docs/BACKEND.md](docs/BACKEND.md).

## Checks

```bash
npm run lint && npm test
```

```bash
cd server && npm test
```

CI runs both on every push and pull request (`.github/workflows/ci.yml`).

## Editing content without the admin area

- Officers, partners, programs, achievements and links: `lib/chapter-content.ts` (partner logos in `assets/partners/`)
- The partnership packet: the PDF in `public/`, its facts and the five ways to partner in `lib/partnership-packet.ts`
- Photos: `lib/photos.ts` (`chapterPhotos` for chapter photos, made with `scripts/prepare-photo.mjs`; the stock photo's credit is in `assets/photos/credits.json`)
- Logos: `assets/brand/svg/` (official files), cut into coin faces and marks by `scripts/cut-coin.mjs`
