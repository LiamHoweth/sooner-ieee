# Unknowns

Things the site either states without a confirmed source, or leaves out until someone confirms them.
Rule: if it isn't confirmed, it stays off the site. Check an item off (or delete it) once answered,
and say where the answer came from.

## 1. Already on the live site: please confirm

- [ ] **Faculty advisor**: removed from the site (2026-10-30) because it wasn't confirmed. Send the current advisor's name and email, and their OK to publish it, to add it back.
- [ ] **Chapter email** ieee@ou.edu. Is it monitored, and by whom? Contact-form notifications will go there.
- [ ] **"More than 50 members"** (Sponsors page). This is inferred from the Outstanding *Large* Student Branch award threshold, not from an actual count. Give a real number or remove it.
- [ ] **Programs** listed under "What we do": robotics and build teams, technical workshops, industry connections, ECE Research Connect, professional growth. Are all of these running now?
- [ ] **"Open to every OU student" / "IEEE membership not required for events."** Is that official chapter policy?
- [ ] **Discord invite** `discord.gg/uYNjF9tX7D`. Is it a permanent (non-expiring) invite?
- [ ] **Sponsorship packet**: the site links one Drive *file*. Your old doc asked for a Drive *folder*. Which link is right, and is the donation-instructions doc current?
- [ ] **Awards source**: currently a LinkedIn post. OU's news article lists 7 awards from the 2026 Region 5 conference, but the site shows 4. Can the other three (Outstanding Engineering Educator, Outstanding Student Branch Counselor, Individual Member Achievement) be shown with names?

## 2. Content to supply (hidden until it exists)

- [ ] **Sponsorship levels for 2026–27**: the Sponsors page and the application form use the levels and benefits from the 2025–26 packet (Dec 2025): Crimson $100+, Gold $1,000+, Diamond $2,500+, non-monetary at matching value, giving through the OU Foundation. Confirm they still hold this year, or send the new packet.
- [ ] **2026–27 officer roster**: names, roles, majors and photoshoot portraits for all 7 officers are on the site (2026-11-27; Liam matched the headshots). Still open: each officer's OK to publish their name and photo, and whether to show personal @ou.edu emails (only the president's is known; the strip shows ieee@ou.edu for everyone).
- [ ] **Event-type descriptions**: General Body Meetings, professional events, entertainment events, the Annual Dodgeball Tournament, and local hackathons (which ones?). Include what happens and how often.
- [ ] **Real chapter photos**: 15 chapter photos from the officers' Drive replaced the stock photos (2026-11-26; see `chapterPhotos` in `lib/photos.ts`). Confirm the chapter is OK with everyone pictured, especially the close-ups (antenna build, soldering, mock interview, microwave night).
- [ ] **Sponsors**: names, tier names and their order, approved logos, links, and the year each applies to.
- [ ] **Membership**: requirements to count as a member (OU Engage? dues? attendance?), and whether to list alumni and how.
- [ ] **Hero graphic**: is the commissioned graphic still coming? The hero now uses the 9/8/2026 Getting Involved GBM photo until then.

## 3. Permissions and decisions

- [ ] **IEEE master brand logo** (blue IEEE kite): is the chapter allowed to show it? Left off for now.
- [ ] **Chapter logo files**: are the 18 SVGs in `IEEE-LOGO-SVG` the final approved marks, Liam chose OU crimson (#5) as the site's primary mark and IEEE blue (#3) as secondary (2026-10-30). If the branch has an officially approved primary, confirm it matches.
- [ ] **Coin effects**: is adding lighting, bevel and thickness to the logo on the 3D coin acceptable? DESIGN.md says never to recolour or redraw the logos.
- [ ] **Alternate colorway names** on the About page: they were matched to the SVGs by eye (Crimson = #5, Blue = #3, Red = #7, Black = #2, Red outlined = #8). Confirm the names and the mapping.
- [ ] **Coin caption wording** ("Primary mark · OU crimson" / "Secondary mark · IEEE blue"): approved, or should it say something else?
- [x] **Old GitHub Pages copy**: unpublished (the repo has no Pages site and the old github.io address returns 404, checked 2026-12-03).
- [ ] **Shared links**: update anything that still points at the old github.io or Railway website addresses (bios, posts, OU Engage) to https://ieeesooners.org.
- [ ] **Bot protection on the public forms.** The contact and sponsor forms rely on rate limits and a honeypot. Cloudflare Turnstile would stop scripted spam. The chapter now has a Cloudflare account, so it needs only a site key and a small change to both forms and the API.
- [ ] **vinext 1.4 upgrade.** Clears the last `npm audit` advisories (2 high, 2 moderate, in the build tool), but needs React 19.3 and a full site check.
- [ ] **Email on the API**: still off (the live `/api/health` said `"email": false` on 2026-12-03). It turns on once the Apps Script mail relay is set up under the chapter Gmail and its URL and secret are added to Railway (docs/BACKEND.md → Email). Railway's Hobby plan blocks SMTP, which is why it uses the relay. Until then, form alerts only show in the officer Inbox, invite links must be copied by hand, and "Forgot password" can't send reset links (an owner resets passwords under Admins).
- [ ] **Automatic website deploys**: add the `CLOUDFLARE_API_TOKEN` secret and `CLOUDFLARE_ACCOUNT_ID` variable to the GitHub repo (docs/BACKEND.md → Website on Cloudflare). Until then, deploy by hand with `npm run deploy`.
- [ ] **Region 5 website competition 2027**: entering or not? The rules aren't published yet; the old guidelines link returns a 404.
- [x] **Domain**: ieeesooners.org is in the chapter's Cloudflare account and serves this site since 2026-12-03 (it replaced an older WordPress.com page).
- [x] **"Sooners" on the logo**: the University gave the chapter permission to use "Sooners" on the logo (confirmed by Liam, 2026-12-03). Still to do: save a copy of the written approval (date, office, what it covers) in the officers' Drive, and confirm it also covers the name "IEEE Sooners", the domain ieeesooners.org and shirts or banners. OU's RSO Policy treats "Sooner(s)" as an OU trademark that needs OU Licensing approval (docs/LEGAL-REVIEW-2026-12-03.md, item 1).

## 4. Legal review follow-ups (2026-12-03)

Details and sources are in docs/LEGAL-REVIEW-2026-12-03.md. These need an officer, OU or IEEE, not code.

- [ ] **IEEE logo review and identifier**: IEEE's brand rules describe a branch identifier as the IEEE Master Brand plus the branch name, and say new unit logos are reviewed by IEEE. Ask IEEE Brand (or Region 5 Student Activities) whether the custom roundel is approved, and whether the site must show the Master Brand, IEEE's copyright line and policy links.
- [ ] **Domain approval from IEEE**: IEEE's domain guidelines ask units to get approval for standalone domains. Ask whether ieeesooners.org needs it.
- [ ] **Student resume bank** (Gold and Diamond sponsor benefit): does one exist, and did every student in it opt in? If not, drop the benefit from the packet and the sponsor form until it does.
- [ ] **Sponsor agreements**: a short written confirmation per sponsor (amount, benefits, logo permission, year), signed by the treasurer or president, and the logo OK on file before the logo is used. Logos on shirts and banners with OU marks may need OU Licensing approval.
- [ ] **Tax wording**: the Sponsors page now says gifts *may* be deductible, less any benefits received, with the OU Foundation sending the receipt. Confirm that wording with the OU Foundation.
- [ ] **Photo consent and copyright**: written OK from each officer for their name and portrait (already in section 2), and from whoever took the chapter photos.
- [ ] **Delete the plaintext database backup** in `outputs/db-backups/` (on the external drive) once an encrypted backup exists.
- [ ] **Movie nights**: showing commercial films to a group usually needs a public-performance licence (OU's library or the venue may have one). Confirm before promoting the next one.
- [ ] **Sooner Racing Team reference**: soonerracing.com currently redirects to an unrelated site. Don't link to it until the team confirms its real domain.
