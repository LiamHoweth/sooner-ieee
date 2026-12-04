# Continue here (status as of 2026-12-03)

Where the site stands and what's left, for whoever picks this up next (human or AI agent). Start
with [FOR-FUTURE-WEBMASTER.md](../FOR-FUTURE-WEBMASTER.md) if you're new.

## Where things run

| Piece | Host | Address |
|---|---|---|
| Website | Cloudflare Worker `ieee-sooners-web` (chapter account), since 2026-12-03 | https://ieeesooners.org and https://www.ieeesooners.org |
| API and database | Railway project **IEEE Sooners**, service `ieee-sooners-api` | https://ieee-sooners-api-production.up.railway.app |

The Railway website service and GitHub Pages are both gone (removed 2026-12-03). Details:
[BACKEND.md](BACKEND.md).

## Left to do

1. **Automatic website deploys.** Add the `CLOUDFLARE_API_TOKEN` repo secret and the
   `CLOUDFLARE_ACCOUNT_ID` repo variable (BACKEND.md → Website on Cloudflare). The first automatic
   run failed without them; until they're set, deploy by hand with `npm run deploy`. The leftover
   `IEEE_API_URL` repo variable from GitHub Pages can be deleted.
2. **Email.** Set up the Apps Script mail relay (BACKEND.md → Email). Until then there are no form
   alerts, invite emails or password-reset emails.
3. **A database backup** (Admin → My account → Backups) into encrypted storage. The Railway workspace
   is Hobby, so there are no scheduled volume backups.
4. **Update shared links** that still point at the old github.io or Railway website addresses.
5. **Confirm with the chapter** (tracked in [UNKNOWNS.md](UNKNOWNS.md)): that everyone pictured is
   OK being on the site, each officer's OK to show their name and portrait, and whether to replace
   "More than 50 members" on Sponsors with the packet's 96 active members (as of 12/1/2025).
6. **Optional:** add one recap photo per past event in the Events archive. Each 2026-27 event folder
   in Drive has candidates, which would help award applications.

## Photo sources

Chapter photos were picked from about 825 Drive photos (2024-25 to 2026-27), favouring recent events
and full rooms, and made with `scripts/prepare-photo.mjs` (rotate, resize to 1600px, optional crop
and brightness, all metadata including GPS stripped). The only stock photo left is the NOAA
lightning image behind the Region 5 band, with its footer credit. Crop rules are in `DESIGN.md` §4.

Club-only rule (2026-11-27): no photos of company representatives, company talks or company
branding, since those companies never agreed to be shown and may not be sponsors now.

| Slot | Photo (`assets/photos/chapter/`) | Drive event folder · original file |
|---|---|---|
| Home hero (background) | gbm-getting-involved-2026 | 2026-27 / 9/8 IEEE GBM: Getting Involved · 20260908_185826.jpg |
| Home Build tile 1 | antenna-build-2026 | 2026-27 / 11/11 Antenna Building · 20261111_185756.jpg |
| Home Build tile 2 | soldering-gbm-2025 | 2025-26 / September GBM: Mini Football Launcher · IMG_6686.HEIC |
| Home "Take the next step" band | led-tree-gbm-2026 | 2026-27 / 11/17 IEEE GBM: LED Christmas Tree · IMG_2784.HEIC |
| About hero | officers-2026 | Officer photoshoot · _DSC3656.JPG (crop 0.162,0.217,0.624,0.702, width 1320) |
| About "Why we exist" | ou-flag-team-2024 | 2024-25 / Pictures · IMG_0303.HEIC |
| About Recognition | region5-team-2026 | 2025-26 / 2026 IEEE R5 Awards Recap · 20260328_080626.jpg |
| Events hero | sound-workshop-demo-2026 | 2026-27 / 10/14 Build Your Own Sound / Pics · 20261014_184520.jpg (crop 0.02,0.05,0.9,0.9) |
| Projects hero | antenna-group-2026 | 2026-27 / 11/11 Antenna Building · IMG_5650.jpg |
| Projects "Build & compete" | antenna-drill-2026 | 2026-27 / 11/11 Antenna Building · 20261111_185832.jpg |
| Projects "Learn & connect" | study-night-2026 | 2026-27 / 10/1 Study Night / Pics · 20261001_193210.jpg (crop 0,0.4,1,0.5625) |
| Sponsors hero | sound-workshop-room-2026 | 2026-27 / 10/14 Build Your Own Sound / Pics · IMG_8568.JPG (crop 0.04,0.2,0.8,0.8) |
| Sponsors "Ways to partner" tile | board-game-night-2026 | 2026-27 / 9/3 Board Game Night / Pics · 20260903_192816.jpg (crop 0,0.38,1,0.5625) |
| News hero | gbm-officers-presenting-2026 | 2026-27 / 9/8 IEEE GBM: Getting Involved · 20260908_185855.jpg |
| Contact hero | microwave-night-2026 | 2026-27 / 10/15 Stuff in a Microwave · DSC00271.ARW |

Focal points (`position`) are set for the tall shots. `officers-2026` is pre-cropped to the 4:3 hero
frame. The Drive folder links are with Liam (the chapter shared them). Don't commit them: this repo
is public, and the folders hold far more photos than the site uses.

### Officer portraits (2026-27)

The 7 officers are in `officers` in `lib/chapter-content.ts` and show in `OfficerStrip` on
About → Leadership. Portraits are 4:5 crops (640px wide) of the Drive "Officer photoshoot"
headshots, in `assets/photos/officers/`. Liam matched file numbers to names; never match faces
yourself. _DSC3654 isn't a 2026-27 officer and isn't used.

| Officer | File | Crop (x,y,w,h) |
|---|---|---|
| Logan Tanner | _DSC3637 | 0.1740,0.3821,0.6262,0.5222 |
| Nathan Schultz | _DSC3624 | 0.1626,0.3629,0.6163,0.5140 |
| Heba Assi | _DSC3652 | 0.2378,0.3632,0.5128,0.4276 |
| Drayden Vo | _DSC3627 | 0.2417,0.4021,0.5423,0.4523 |
| Amen Ftirich | _DSC3632 | 0.0954,0.2723,0.7741,0.6456 |
| Thawng Mung | _DSC3622 | 0.1547,0.3044,0.6508,0.5428 |
| Swarga Ribhu | _DSC3640 | 0.0693,0.3684,0.6952,0.5798 |

The yearly update steps are in FOR-FUTURE-WEBMASTER.md → Updating the officers each year. The
officer slides also list class, hometown and interests; they're left off on purpose, so ask before
adding any of it.
