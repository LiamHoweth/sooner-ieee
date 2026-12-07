# Webmaster handoff

This is the checklist for passing the IEEE Sooners website to the next webmaster. Do it with them in
person if you can, before your last semester ends.

## 1. What exists

| Thing | Current owner | Where |
|---|---|---|
| Code repository | Liam Howeth (GitHub `LiamHoweth`) | https://github.com/LiamHoweth/sooner-ieee |
| Website hosting and domain | Chapter Cloudflare account | Worker `ieee-sooners-web` → https://ieeesooners.org (domain registered through Cloudflare, renews June 6, 2027) |
| Deploy token | Repo secret `CLOUDFLARE_API_TOKEN` and variable `CLOUDFLARE_ACCOUNT_ID` | **Not set yet** (2026-12-03): until they are, deploy by hand with `npm run deploy`. Rotate the token at each handoff (docs/BACKEND.md → Website on Cloudflare) |
| API and database | Liam Howeth's Railway account | Project **IEEE Sooners** → service `ieee-sooners-api` → https://ieee-sooners-api-production.up.railway.app |
| Admin accounts | Inside the site (Admin → Admins) | `/admin` |
| Event calendar | Chapter Google account `ieee.sooner@gmail.com` | Google Calendar |
| Chapter email | `ieee@ou.edu` | OU |
| Email for alerts and password resets (optional) | Chapter Gmail, through the Apps Script mail relay | **Not set up yet** (2026-12-03). Railway variables `MAIL_RELAY_*` (docs/BACKEND.md → Email) |
| Backup private key | Webmaster, offline (password manager) | Opens encrypted backups (docs/BACKEND.md → Backups) |

> Long-term goal: move the repo into a chapter-owned GitHub organization and the Railway project
> into a chapter-owned workspace, so nothing depends on one student's personal account. The
> website and domain are already on the chapter's Cloudflare account.

Keep passwords for shared chapter accounts in a password manager that the officers share. Never put
them in this repo, Discord or email. Turn on two-step verification for GitHub, Cloudflare, Railway and the
chapter Gmail, since each one can change the live site.

Security settings to keep (set 2026-12-03): branch protection on `main` (pull request and passing
CI checks required), Dependabot alerts and security updates, CodeQL code scanning, and secret
scanning with push protection. After any transfer, check they're still on under **Settings → Code
security** and **Settings → Branches**.

## 2. Hand over the code (GitHub)

Pick one:

- **Transfer the repository** (recommended): **Settings → General → Danger Zone → Transfer
  ownership** to the new webmaster or to a chapter GitHub organization.
  - Railway's GitHub app must be given access to the repo under its new owner, or API deploys stop.
  - Afterwards, check that the `CLOUDFLARE_API_TOKEN` secret and `CLOUDFLARE_ACCOUNT_ID` variable
    are still set (**Settings → Secrets and variables → Actions**), or website deploys stop.
  - The address stays https://ieeesooners.org either way: the domain is on the chapter's Cloudflare
    account, not tied to GitHub.
- **Add them as a collaborator** with Admin access (**Settings → Collaborators**). This is a good
  first step while you're still around.

After transferring, rotate the mail relay secret (a new `SECRET` script property in Apps Script
and the same value in Railway's `MAIL_RELAY_SECRET`), so the outgoing webmaster's copy stops working.

## 3. Hand over the API (Railway)

Pick one:

- **Transfer the Railway project** (keeps the database, images, variables and history).
  1. In the project, go to **Settings → Transfer Project**.
  2. Choose the new webmaster or a chapter workspace. They must accept within 24 hours, and the
     destination needs a Hobby or Pro plan.
  3. Usage is billed to the destination from then on. See
     [Railway's project docs](https://docs.railway.com/projects).
- **Redeploy from scratch on their account.**
  1. Download a **Database backup** and copy the images (docs/BACKEND.md → Backups).
  2. Follow *Setting it up again from scratch* in docs/BACKEND.md on their account.
  3. Restore the backup onto the new volume.
  4. Point the website at the new API domain (the default in `scripts/deploy-cloudflare.mjs`), add
     https://ieeesooners.org and https://www.ieeesooners.org to the new API's `ALLOWED_ORIGINS`,
     and redeploy the website with `npm run deploy`.

Either way, confirm:

- `https://<api-domain>/api/health` returns `ok`.
- Posts appear on `/news`.
- Sign-in works.
- A test partnership inquiry and a test Contact-page message both show up in the admin **Inbox**.
  Delete them afterwards (owners only).

## 4. Hand over the admin area

1. Sign in as an owner and open **Admins**.
2. **Invite the new webmaster**: **Invite officer**, role **Owner**, then copy the link and send it to
   them privately. They choose their own username and password. The link works once and expires after
   7 days.
   - Or use **Add with a password** and give them a temporary password, which they then change under
     **My account**.
3. **Keep at least two owners** at all times: the webmaster and the president, for example.
4. Disable accounts for officers who have graduated or left. Disabling keeps their posts and shows
   their name on them.

## 5. Every semester

- [ ] Update the officer roster in `lib/chapter-content.ts`
- [ ] Invite the new officers (Admins → Invite officer) and disable accounts for those who left
- [ ] Update current partners in `lib/chapter-content.ts` and their logos in `assets/partners/` (logos need the partner's permission)
- [ ] Each fall, replace the partnership packet PDF in `public/` and update `lib/partnership-packet.ts` (file name, facts, ways to partner)
- [ ] Make an encrypted backup (`npm run backup` with `BACKUP_PUBLIC_KEY` set) and copy it off Railway, or download a database backup (Admin → My account → Backups) into encrypted storage
- [ ] Railway volume backups need a Pro workspace. If you're on Pro, confirm they're scheduled; if not, the backup in the line above is your only one
- [ ] Swap in new chapter photos (people pictured must be okay with it) and update the credits
- [ ] Run `npm run lint && npm test` and `cd server && npm test`
- [ ] Check the site on a phone

## 6. When something breaks

| Symptom | Likely cause | Fix |
|---|---|---|
| Posts page says "Posts are taking a break" | API down, or the site was built with the wrong API address | Open `<api>/api/health`. Check Railway deploy logs, then the API address in `scripts/deploy-cloudflare.mjs`, and redeploy the website. |
| Admin says "Admin is not connected" | Site built without the API address | Redeploy with `npm run deploy`, which sets it. |
| Live site has no styles or scripts | Site built below a base path (`SITE_BASE_PATH`) | `npm run deploy` refuses such a build. Unset the variable and redeploy, or roll back in Cloudflare. |
| Deploy website workflow fails with "necessary to set a CLOUDFLARE_API_TOKEN" | Repo secret missing or expired | Create a token and save it (docs/BACKEND.md → Website on Cloudflare), then re-run the workflow. |
| "Forgot password" says email isn't set up | The mail relay isn't configured | An owner sets a new password under **Admins**, or set up email (docs/BACKEND.md → Email). |
| Images, posts or forms blocked in the browser console ("Content Security Policy") | API moved, or a new embed host | The CSP comes from `scripts/cloudflare-headers.mjs`. New iframe hosts go in its `frame-src`. |
| Contact form fails, or the Inbox says "Not found" | API is older than the website (no `/api/messages`) | Redeploy the Railway API from the latest `main`. Migrations run on their own at startup. |
| "This invite link has expired or was already used" | The link is over 7 days old, was used, or was cancelled | An owner makes a new invite under Admins. |
| Invite links point at the wrong address | `ADMIN_URL` on Railway is out of date | Set it to the live admin page, for example after a repo transfer. |
| Sign-in works locally but not on the live site | Origin missing from `ALLOWED_ORIGINS` | Add the exact site origin (no path) on Railway and redeploy. |
| Images missing after a deploy | Volume not mounted or `DATA_DIR` wrong | The volume must be at `/data` with `DATA_DIR=/data`. |
| "Too many sign-in attempts" | 10 wrong passwords from that device (or 50 an hour from everywhere) | Wait 15 minutes, try another device, or an owner resets the password. |
| Locked out, no owner can sign in | All owners lost their passwords | Run `railway ssh --service ieee-sooners-api` from the `server/` folder, then `node --disable-warning=ExperimentalWarning scripts/set-password.mjs <username> --owner` (the container has no npm). It asks for the new password. |
| Events page empty | Calendar feed unavailable at build time | Re-run the **Deploy website** workflow in GitHub Actions. Check the calendar is still public. |
| Fonts look wrong locally | Stale `.vinext/fonts` cache after moving the folder | Delete `.vinext/fonts/*` and restart the dev server. |
