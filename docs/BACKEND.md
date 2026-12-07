# Backend (API on Railway)

The site has two halves on two hosts:

- **Website:** static files on Cloudflare (`ieee-sooners-web`, at https://ieeesooners.org). See
  **Website on Cloudflare** below.
- **API:** a small Node service in `server/`, hosted on Railway. Everything officers change while the
  site is running goes through it: news posts, images, admin accounts, partnership inquiries and
  contact messages.

Railway no longer hosts the website (its `ieee-sooners-web` service was removed on 2026-12-03).

```
Visitor / officer browser
   │  static pages from Cloudflare "ieee-sooners-web" (deploy/cloudflare/)
   │  JSON + images from the API (https://ieee-sooners-api-production.up.railway.app)
   ▼
Railway service "ieee-sooners-api"  (server/, Node 22+, Hono)
   └── volume mounted at /data
         ├── ieee-sooners.sqlite   (posts, admins, sessions, invites, applications, messages, audit log)
         └── uploads/              (images officers upload)
```

The API deploys from GitHub with Railpack, keeps SQLite on a persistent volume, runs one replica,
and stores scrypt-hashed passwords.

## What the API does

| Area | Routes | Who |
|---|---|---|
| Health | `GET /api/health` | anyone (Railway health check) |
| News posts | `GET /api/posts`, `GET /api/posts/:slug` | anyone, published posts only (the list leaves out expired posts) |
| Images | `GET /uploads/:file` | anyone |
| Partnership form | `POST /api/sponsor-applications` (the old name, kept so saved data and links still work) | anyone (rate-limited, spam trap) |
| Contact form | `POST /api/messages` | anyone (rate-limited, spam trap) |
| Invite links | `POST /api/invites/lookup`, `POST /api/invites/accept` | anyone holding a valid invite token |
| Sign in | `POST /api/auth/login`, `/logout`, `/forgot`, `/reset`, `GET/PATCH /api/auth/me`, `POST /api/auth/password` | admins |
| Content | `/api/admin/posts…`, `/api/admin/uploads…`, `/api/admin/sponsor-applications…` | any admin |
| Inbox | `GET /api/admin/messages`, `PATCH /api/admin/messages/:id`, `GET /api/admin/inbox/counts` | any admin |
| Accounts and backups | `/api/admin/users…`, `/api/admin/invites…`, `/api/admin/export`, `/api/admin/backup.sqlite`, delete application or message | **owners** only |

The public posts page is `/news`. Old `/posts` links land on a "News has moved" page that sends
visitors to `/news`. The API paths stay `/api/posts`.

### Contact messages

`POST /api/messages` takes JSON:

| Field | Rule |
|---|---|
| `name` | required, 1–120 characters |
| `email` | required, valid email (stored lowercase) |
| `organization` | optional, up to 160 characters |
| `topic` | one of `Partnership`, `Membership`, `Events`, `Press`, `Other` (`Sponsorship`, from older pages, is saved as `Partnership`) |
| `message` | required, 10–5000 characters |
| `website` | honeypot. Leave it empty; real visitors never see it |

Replies: `201 {"ok":true}` when stored. A non-empty `website` also gets `201 {"ok":true}`, but nothing
is stored. `400 {"error","field"}` when a field fails validation, `429 {"error"}` after 5 messages from
one IP in 10 minutes, and `413` above 64 KB. When email is on, `NOTIFY_EMAILS` (default `ieee@ou.edu`)
gets an alert with Reply-To set to the sender.

Admin routes (any signed-in officer):
- `GET /api/admin/messages?status=open|archived|all` (default `open`) returns
  `{ messages: [{ id, name, email, organization, topic, message, createdAt, readAt, readBy, archivedAt, archivedBy }], unread }`.
  `readBy` and `archivedBy` are officer display names.
- `PATCH /api/admin/messages/:id` with `{ read?: boolean, archived?: boolean }` returns `{ message }`.
  Archiving also marks the message read.
- `DELETE /api/admin/messages/:id` is **owner-only**.
- `GET /api/admin/inbox/counts` returns `{ messages, applications }`: unread open messages, and
  partnership inquiries still marked `new`. These feed the nav badge.

### Invite links for officer accounts

Owners can still create an account with a typed password (`POST /api/admin/users`). Invites are the
other option:

- `POST /api/admin/invites` (owner) with `{ email?, displayName?, role: "admin"|"owner", sendEmail? }`
  returns `201 { invite, token, url, emailed }`. `url` is `ADMIN_URL#invite=<token>` (a `#fragment`
  never reaches a server, so the token stays out of access logs; older `?invite=` links still work
  until they expire). The token is
  random and only its SHA-256 hash is stored, so the link is shown once. It works once and expires
  after 7 days. With `sendEmail: true`, an email address and site email set up (see **Email**), the link is emailed too.
- `GET /api/admin/invites` (owner) lists pending invites (not used, revoked or expired).
- `DELETE /api/admin/invites/:id` (owner) revokes one.
- `POST /api/invites/lookup` with `{ token }` returns `{ invite: { email, displayName, role, expiresAt } }`,
  or `410` if the link is unknown, used, revoked or expired.
- `POST /api/invites/accept` with `{ token, username, password, displayName, email, remember? }`
  creates the account with the invite's role, uses up the token and returns the same
  `{ token, expiresAt, admin }` as sign-in. A taken username or email returns `409`, and the link
  still works for another try. If the invite was made for an email address, the account must use
  that address (`400`, `field: "email"` otherwise).
- When an owner is demoted or disabled, the invites they created and nobody used yet are revoked.

Tokens go in the request body, not the URL path, so they stay out of Railway's request logs. Both
public invite routes share a limit of 30 requests per IP per 15 minutes.

### Post expiry ("Hide after")

Posts have an optional `expiresAt` (ISO time, or `null`). After it passes, the post drops out of
`GET /api/posts`, which feeds the News page and the home page. `GET /api/posts/:slug` still returns
it, so shared links keep working. In `PATCH`, `expiresAt: null` clears it, and leaving it out keeps the
saved value. It must be later than `publishedAt` when both are sent.

Security notes (audited 2026-12-03; regression tests in `server/test/security.test.ts`):

- **Passwords:** scrypt (`scrypt-v2`: N=2^17, r=8, p=1), 12 characters minimum. Older `scrypt-v1`
  hashes still work and are upgraded at the next sign-in. `npm run hash-password` and
  `set-password` share `server/scripts/password-hash.mjs`, which must match `src/auth.ts`.
- **Sign-in limits:** 30 attempts per address per 15 minutes; 10 failed attempts per account from
  one address per 15 minutes; 50 failed attempts per account from everywhere per hour. Successful
  sign-ins don't count, so a stranger can't lock an officer out from their own device. IPv6
  clients are counted per /64.
- **Client address:** behind Railway (detected from `RAILWAY_ENVIRONMENT_ID` and friends) the API
  trusts `X-Real-IP`, which Railway documents as the client address, then the last
  `X-Forwarded-For` hop. Elsewhere it uses the socket address unless `TRUST_PROXY=true`. If a CDN
  is ever put in front of the API, revisit this, or every visitor shares one rate-limit bucket.
- **Sessions:** random tokens stored as SHA-256 hashes. They last 12 hours, or 30 days with "keep
  me signed in". Changing a password, resetting it, or disabling an account signs that person out.
- **Account email:** changing it needs the current password, emails the old address, and cancels
  any reset links. A stolen session alone can't redirect password resets.
- **Reset links:** one live link per account (a new request cancels older ones), burned atomically
  before the password is hashed, cancelled by any password or email change.
- **Cross-site requests:** CORS only answers the origins listed in `ALLOWED_ORIGINS`.
- **Post content:** checked against a fixed block schema (`server/src/posts.ts`). There is no raw
  HTML. Links must be `https://`, `mailto:` or a site path (`//host` and `/\host` are refused),
  and videos must be YouTube or Vimeo. The website re-checks links, image addresses (API only) and
  video ids again when it renders a post.
- **Uploads:** identified by their file bytes, not their name. Only JPEG, PNG, WebP and GIF up to
  8 MB are accepted, and each officer can upload 150 images (500 MB) a day.
- **Request size:** JSON bodies are capped (16 KB on most routes); too-large requests get `413`.
- **Form alerts:** at most 30 alert emails an hour, so a flood of form spam can't use up the mail
  quota that resets and invites need. Everything is still saved to the inbox.
- **Owner-only data:** account management, invites, exports (JSON and the partnership-inquiry CSV), backups,
  and deleting inbox items.
- **Account safety:** the last owner can never be removed or demoted (checked in one transaction).
- **Retention:** contact messages archived, and partnership inquiries declined, more than
  `RETENTION_MONTHS` (default 24) ago are deleted by the hourly housekeeping job.

## Environment variables

Set these in Railway → service → **Variables**. Never commit real values.
`server/.env.example` has the same list with comments.

| Variable | Example | Notes |
|---|---|---|
| `NODE_ENV` | `production` | |
| `DATA_DIR` | `/data` | **Required.** The volume mount path. The service refuses to start without it in production. |
| `PUBLIC_API_URL` | `https://ieee-sooners-api-production.up.railway.app` | The service's public URL, used for image links. |
| `ALLOWED_ORIGINS` | `https://ieeesooners.org,https://www.ieeesooners.org` | Scheme and host only, no path. Don't list shared hosting origins such as `https://liamhoweth.github.io`: every site there shares that origin. |
| `SITE_URL` | `https://ieeesooners.org` | |
| `ADMIN_URL` | `https://ieeesooners.org/admin` | Used in invite and password-reset emails. |
| `BOOTSTRAP_OWNER_USERNAME` | `liam` | Creates the first owner **only when no admins exist**. Remove it after the first deploy. |
| `BOOTSTRAP_OWNER_EMAIL` | `you@gmail.com` | |
| `BOOTSTRAP_OWNER_PASSWORD_HASH` | `scrypt-v2$…` | From `cd server && npm run hash-password`. |
| `MAIL_RELAY_URL` | `https://script.google.com/macros/s/…/exec` | Email through the Apps Script relay (see **Email** below). Use this on Railway's Hobby plan. |
| `MAIL_RELAY_SECRET` | 32+ random characters | Must match the script's `SECRET` property. At least 16 characters, or the relay stays off. |
| `SMTP_HOST`, `SMTP_PORT` | `smtp.gmail.com`, `465` | Optional email over SMTP instead. **Railway blocks SMTP on the Hobby plan** (Pro and up only). |
| `SMTP_USER`, `SMTP_PASS` | chapter Gmail and its **App Password** | Turn on 2-Step Verification for the Gmail account, then create an App Password. |
| `SMTP_FROM` | `IEEE Sooners <ieee.sooner@gmail.com>` | |
| `NOTIFY_EMAILS` | `ieee@ou.edu` | Who gets partnership-inquiry and contact-message alerts, comma-separated. Blank means `ieee@ou.edu`. |
| `TRUST_PROXY` | (unset) | Leave unset on Railway (detected automatically). `true` trusts `X-Real-IP`/`X-Forwarded-For` elsewhere; `false` never does. |
| `RETENTION_MONTHS` | `24` | Archived messages and declined applications older than this are deleted. `0` keeps everything. |
| `BACKUP_PUBLIC_KEY` | `-----BEGIN PUBLIC KEY-----…` | Optional. Makes `npm run backup` write the database encrypted (see **Backups**). Public key only; never put the private key on Railway. |

## Email

**Status: not set up yet.** On 2026-12-03 the live API's `/api/health` reported `"email": false`,
so nothing is emailed: no form alerts, no invite emails, no password-reset links. Follow the steps
below to turn it on.

Once it's on, every partnership inquiry and contact message emails `NOTIFY_EMAILS` (default
`ieee@ou.edu`), with Reply-To set to the sender, so officers can answer straight from the inbox. The
same channel sends invite links and password resets. Reset links go to the email on the officer's
admin account, which can be any address (an `@ou.edu` address works). Microsoft-hosted inboxes such
as OU's sometimes file automated mail as junk, so tell officers to check there the first time.

Railway's Hobby plan blocks SMTP, so the API sends mail over HTTPS to a small Google Apps Script
(`server/scripts/mail-relay.gs`) that runs under the **chapter Gmail** and sends from it. It's free,
needs no extra service, and Gmail's own servers keep it out of spam folders. If both the relay and
SMTP are set, the relay is used.

Set it up once (about 10 minutes), signed in to the chapter Gmail:

1. Make a secret: run `node -e "console.log(require('crypto').randomBytes(24).toString('hex'))"` and
   keep the output somewhere safe for the next steps (a password manager, not a chat or a file in
   the repo).
2. Go to https://script.google.com, click **New project**, name it "IEEE Sooners mail relay", and
   replace the editor's contents with `server/scripts/mail-relay.gs`.
3. **Project settings** (gear) → **Script properties** → **Add script property**: name `SECRET`,
   value: the secret from step 1. Save.
4. Back in the editor, pick `sendTest` in the function menu and click **Run**. Approve the
   permission prompt (it asks to send email as you). You should get a test email.
5. **Deploy** → **New deployment** → type **Web app**. Execute as **Me**, Who has access
   **Anyone**. Deploy and copy the **Web app URL** (ends in `/exec`).
6. In Railway → **ieee-sooners-api** → **Variables**, add `MAIL_RELAY_URL` (the URL) and
   `MAIL_RELAY_SECRET` (the secret). Railway redeploys the API.
7. Check `GET /api/health` on the API: it now says `"email": true`. Send a test message from the
   Contact page and confirm it reaches `ieee@ou.edu`.

"Anyone" access is safe: without the secret the script refuses to send, and it sends to at most 10
addresses per message. Gmail allows about 100 emails a day from a regular account, far more than
the site uses. To rotate the secret, change it in both places. The script belongs to the chapter
Gmail, so it moves with that account when the webmaster changes. If you edit the script later,
use **Deploy → Manage deployments → Edit → New version** so the URL stays the same.

Without email the site works the same, except:
- partnership and contact alerts aren't emailed (they still appear in the Inbox)
- invite links have to be copied by hand
- "Forgot password" tells people to ask an owner, who sets a new password for them under **Admins**

`ADMIN_URL` is also the base of invite links, so it must be the real admin page address.

## Current deployment

| | |
|---|---|
| Railway project | **IEEE Sooners** (workspace "Liam Howeth's Projects") |
| Service | `ieee-sooners-api`, deployed from GitHub `LiamHoweth/sooner-ieee`, branch `main`, root `/server` |
| Public URL | https://ieee-sooners-api-production.up.railway.app |
| Volume | `ieee-sooners-api-volume`, 5 GB, mounted at `/data` (the API refuses to deploy without it) |
| Website | Cloudflare Worker `ieee-sooners-web` (static assets) at https://ieeesooners.org, see **Website on Cloudflare** |
| API site links | `SITE_URL` and `ADMIN_URL` point at https://ieeesooners.org (invite links, password resets) |

Pushes to `main` that change `server/**` redeploy the API automatically (confirmed 2026-11-27: it
starts building within seconds of a merge). The website deploys to Cloudflare from GitHub Actions
after CI passes on `main`. The `BOOTSTRAP_OWNER_*` variables were removed on 2026-11-27
after admins existed.

**Railway CLI on Windows:** `railway config plan/apply` can fail with "requires Railway CLI 5.42.1
or newer" even on a newer CLI. The IaC package re-runs the CLI through the `_` environment variable,
which Git Bash points at a script Node can't execute. Run it from PowerShell with
`$env:_ = "<path to>\@railway\cli\bin\railway.exe"` first.

## Website on Cloudflare

The website is plain files (`dist/client`) served by a Cloudflare Worker with static assets, on the
chapter's Cloudflare account, which also holds the `ieeesooners.org` domain. **Live since
2026-12-03.** Before that it ran on Railway (`ieee-sooners-web`, removed 2026-12-03) and, earlier,
on GitHub Pages (workflow removed 2026-12-03).

| | |
|---|---|
| Worker | `ieee-sooners-web` on the chapter Cloudflare account, config `deploy/cloudflare/wrangler.jsonc` |
| Addresses | https://ieeesooners.org and https://www.ieeesooners.org (Worker custom domains; Cloudflare manages their DNS records and certificates) |
| Deploy | `npm run deploy` (`scripts/deploy-cloudflare.mjs`): builds with `NEXT_PUBLIC_API_URL` set to the production API, refuses to deploy a build that points at localhost, writes `dist/client/_headers`, then runs `wrangler deploy` |
| Automatic deploys | `.github/workflows/deploy-cloudflare.yml` runs `npm run deploy` after CI passes on a push to `main`. It needs the repo secret `CLOUDFLARE_API_TOKEN` and the repo variable `CLOUDFLARE_ACCOUNT_ID`. **Neither is set yet** (2026-12-03), so the first automatic run failed and every deploy so far was by hand |
| Pages and 404s | `/about` serves `about.html` (`/about.html` redirects there); unknown paths get `404.html` |
| Headers | `scripts/cloudflare-headers.mjs` writes `_headers`: HSTS, CSP (only this site, the API, the calendar and YouTube/Vimeo embeds), frame blocking, Permissions-Policy, COOP, and a year of caching for hashed `/_next/static` files. A new embed host needs a `frame-src` entry there |
| Script policy | `npm run build` ends with `scripts/csp.mjs`, which adds a `<meta>` CSP to every page allowing only `/_next` scripts and that page's own inline scripts by hash. Injected scripts are refused |
| API address | Baked in at build time. If the API moves, change the default in `scripts/deploy-cloudflare.mjs` (or set `NEXT_PUBLIC_API_URL` in the workflow) and redeploy |
| Base path | None: the site is served from the domain root. `npm run deploy` refuses a build made with `SITE_BASE_PATH` set |

**Deploy token** (for the GitHub workflow): in Cloudflare, **My Profile → API Tokens → Create
Token → Edit Cloudflare Workers**, limited to the chapter account and the `ieeesooners.org` zone.
Save it with `gh secret set CLOUDFLARE_API_TOKEN` (it prompts for the value; never paste it into a
file or chat), and the account ID (Cloudflare dashboard → **Workers & Pages**, right-hand column)
with `gh variable set CLOUDFLARE_ACCOUNT_ID`. Rotate the token at each handoff. The repo variable
`IEEE_API_URL` is left over from the old GitHub Pages workflow; nothing reads it, so it can be
deleted.

**Deploy by hand:** `npx wrangler login` (approve in the browser, on the chapter account), then
`npm run deploy` from the repo root.

**Roll back:** in Cloudflare, **Workers & Pages → ieee-sooners-web → Deployments**, pick an earlier
version and deploy it.

## Infrastructure as code

The service's settings live in **`server/.railway/railway.ts`**, using Railway Infrastructure as
Code:
- the GitHub source and `/server` root
- the build and start commands
- the health check and restart policy
- one replica
- the required `/data` mount and the volume

Environment variables are **not** in that file (they're "unmanaged"), so no secrets are in the repo.

To change a setting, edit the file and run these from `server/`:

```bash
railway config plan
```

Read the plan. **It must say `0 to destroy`.** Railway doesn't report the API's `requiredMountPath` back, so every plan
shows `deploy.requiredMountPath (null → "/data")` as a change; that line is harmless. Never apply a plan that detaches or removes
`ieee-sooners-api-volume`: that is every post, image and admin account.

```bash
railway config apply
```

The old `server/railway.json` (Config as Code, which Railway retires on 2026-12-01) has been
removed. Nothing reads it any more.

## Setting it up again from scratch (new account)

1. Install the CLI (`brew install railway`) and sign in (`railway login`).
2. In `server/`, create a project: `railway init --name "IEEE Sooners"`.
3. Add the service, a volume and a domain:
   - `railway add --service ieee-sooners-api`
   - `railway service link ieee-sooners-api`
   - `railway volume add --mount-path /data`
   - `railway domain --service ieee-sooners-api --port 8080`
4. Set the variables from the table above with
   `railway variable set KEY=value --service ieee-sooners-api --skip-deploys`. Include `PORT=8080`
   and the `BOOTSTRAP_OWNER_*` values.
5. Run `npm install`, then `railway config plan`. If it shows **0 to destroy**, run
   `railway config apply`. This connects the GitHub repo with root `/server` and starts a deploy.
   - If the repo has a new owner, change the `github('…')` line in `.railway/railway.ts` first.
   - Railway's GitHub app must have access to the repo.
6. Check `https://<domain>/api/health`. It should return `{"ok":true,…}`.
7. Point the website at the new API (see **Website on Cloudflare**: `NEXT_PUBLIC_API_URL` in
   `scripts/deploy-cloudflare.mjs`), redeploy it, and add its address to the API's `ALLOWED_ORIGINS`.
8. Sign in at `<site>/admin` with the bootstrap owner, then delete the `BOOTSTRAP_OWNER_*` variables.
9. Under the API service's **Settings**, turn on **Wait for CI** so a failing check blocks deploys.

## Adding the first owner to an existing deployment

The API runs fine with no admin accounts. To create the first owner:

1. On your computer, run `cd server && npm run hash-password` and type the password.
2. Set the variables. Setting them redeploys the service, which creates the owner because no admins
   exist yet:
   - `railway variable set BOOTSTRAP_OWNER_USERNAME=… BOOTSTRAP_OWNER_EMAIL=… --service ieee-sooners-api --skip-deploys`
   - `railway variable set BOOTSTRAP_OWNER_PASSWORD_HASH='scrypt-v2$…' --service ieee-sooners-api`
3. Sign in, then delete the three variables.

## Backups and restores

There are three layers. Use every one that's available to you.

1. **Railway volume backups** need a **Pro** workspace. The current Hobby workspace can't schedule
   them. If the chapter moves to Pro, turn on daily and weekly backups in the service's Backups tab.
   See [Railway's backup docs](https://docs.railway.com/volumes/backups). Until then, rely on 2 and
   3, and download a backup every semester.
2. **Owner download** (Admin → My account → Backups):
   - *Database backup* is the full SQLite file: posts, applications and admin accounts with their
     password hashes. Treat it like a password: keep it in encrypted storage and delete stray copies
     from Downloads.
   - *Content export (JSON)* is a readable copy of the posts and applications, with image URLs.
3. **Server snapshot**: `railway ssh` into the service, then run
   `DATA_DIR=/data npm run backup`. This writes the database and `uploads/` into
   `/data/backups/<timestamp>/`.
   - **Encrypt it.** On your own computer run `cd server && npm run backup-keys`. Put the contents
     of `backup-public.pem` in the API's `BACKUP_PUBLIC_KEY` variable. Keep `backup-private.pem`
     offline (a password manager or encrypted drive) and pass it to the next webmaster. Backups
     then hold only `ieee-sooners.sqlite.enc`; open one with
     `npm run decrypt-backup -- ieee-sooners.sqlite.enc backup-private.pem`.
   - **Take it off the volume.** `/data/backups` is on the same volume as the data, so it doesn't
     survive losing the volume. Download each encrypted backup (for example with `railway ssh`) to
     chapter storage such as a shared Google Drive folder. Uploaded images are already public, so
     only the database needs protecting.

**To restore onto a fresh service:** create the service (steps 1–5 above) and stop it. Copy the
backed-up `ieee-sooners.sqlite` and `uploads/` folder onto the new volume at `/data` (use
`railway ssh` with a file upload, or a temporary service that mounts the volume). Then start it.
Admin accounts and passwords come back with the database.

## Limits and costs

- **One replica only.** SQLite on a single volume is right for a club site. If the site ever needs
  several replicas, move to Postgres and object storage first.
- **Uploads:** about 8 MB each, and the admin page shrinks photos to 2000px WebP before upload.
  A few thousand images fit comfortably in a 5 GB volume.
- **Cost:** Railway bills by usage. A service this small idles at very little, but check the
  current plan in the Railway dashboard. The volume is the main ongoing cost.

## Database migrations

`MIGRATIONS` in `server/src/db.ts` runs on start, in order:

| # | Change |
|---|---|
| 1 | Original schema |
| 2 | `posts.expires_at` ("Hide after") |
| 3 | `contact_messages` table |
| 4 | `admin_invites` table |

All four are live on the production API (checked 2026-12-03). New migrations run on their own when
the API starts after a push to `main` that touches `server/**`, and existing data is kept. If the
website ever ships a feature before the API that backs it, that page gets 404s until the API
redeploys, so merge API changes first.

## Changing the API

- The post block schema exists twice and must match: `server/src/posts.ts` (validation) and
  `lib/posts.ts` (website rendering and editor).
- Add database changes as a **new** entry at the end of `MIGRATIONS` in `server/src/db.ts`. Never
  edit a migration that has already shipped.
- Run `cd server && npm test` before pushing. The tests cover sign-in, permissions, uploads,
  validation, rate limits, CORS, contact messages, invites and post expiry.
