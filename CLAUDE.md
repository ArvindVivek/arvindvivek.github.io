# arvindvivek.github.io — operating manual

Personal site: a menu beside eight one-screen sections (DESIGN.md). Next.js 16 App Router, static export
(`output: "export"`, trailing slashes, unoptimized images). The main address is
https://arvindvivek.vercel.app (`SITE_URL` in `lib/site.ts`). Also read AGENTS.md (managed by Next).

## Status (2026-12-23)
- Redesigned the same day (3.0.0), replacing the "Lights On" gallery, which was 29 screens long and lagged.
  Owner's rules: short, no scroll effects, click a menu to see things, no written pitch about Arvind.
- **This is branch `space`, the source of https://arvindvivek.github.io only** (`.github/workflows/deploy.yml`; Vercel is
  switched off for it in `vercel.json`). It is to become the 3D space site; until then it shows a copy of the personal
  site. The Vercel site is branch `main`: never change it from here, never merge the two (owner, 2026-12-23).
- Content lives in `content/*.json`, read through `lib/content.ts` getters only.

## Content rules
- The Projects section (id `projects`) shows ValVision, E4, AutoLabel and Spark large, in that order, then "More":
  Ukiyo Duels, Hanoot, Ukiyo, Glint, Playground, leading to Kitchen Labs (all pinned in
  `tests/unit/content.test.ts`; owner, 2026-12-23). No app counts or category lists. Copy and URLs of the studio's
  apps come from its `catalog.json`; ValVision is not a studio app and its pictures come from its live site.
- Hanoot is `coming-soon` with no links until it is in the App Store.
- Day 1, Lumina, Mosaic, Synapse, Thrifty and Strawberry are hackathon builds, not studio apps.
- Hackathon facts follow https://overnight-arvind.vercel.app, the full gallery. Order on the page: projects,
  then hackathons.
- Home shows no job title. Projects and Hackathons each open with one line saying what they are (owner, 2026-12-23).
- Award logos in `public/media/awards/` are cut to fill a medal's round face; an award with none gets an icon in
  `components/Honors.tsx`. Card names must fit four lines: keep `name` short.
- Text is facts only: job titles, dates, resume bullets. No taglines about Arvind, nothing in the first person.
- Diploy's logo is the black arrow and its link is https://diploy.io; SimpleCell's is the blue microscope.
  Both came from the owner.
- `vercel.json` redirects every old `/work/<slug>/` page: hackathon and app pages to their section, removed
  apps to the studio, the rest home. On GitHub Pages those links show the 404 page.
- Community is the volunteering section (`content/volunteer.json`), renamed by the owner on 2026-12-23.

## Gate
`npm run gate` = typecheck, lint (`--max-warnings=0`), vitest, `next build`, Playwright
(desktop 1440x900 + iPhone 15). Playwright reuses a server on :3778 (`npx serve out -l 3778`) or `PW_BASE_URL`.
`node scripts/icon.mjs` cuts the site icon from `art/avatar.png` (the owner's astronaut, also their
profile picture; `art/astronaut.py` is the Blender model). `node scripts/og.mjs` redraws the share image and needs that
server. Rebuild after either.

## Gotchas (with root causes)
- **No CSS scroll-snap.** `y mandatory` and `proximity` both pull a mouse wheel's 120px steps back to where they
  began, so the page never left the first section. `components/Rail.tsx` waits for `scrollend`, then moves to the
  next whole section in the direction of travel. The e2e wheel test pins it.
- Every section must fit one screen from 1280x720 up, in every tab and row; the e2e test clicks through them all.
  The timeline's details pane may scroll inside itself on short screens (Amazon, Berkeley).
- Never run `next dev` while agents work: it rewrites `tsconfig.json` includes and AGENTS.md.
- Scratch Playwright scripts are ESM, which ignores NODE_PATH: import
  `<repo>/node_modules/playwright/index.mjs` by absolute path.
- Brand icons: lucide has none; use simple-icons server-side through `getBrand`. It has no LinkedIn icon, so that
  path is inline in `app/page.tsx`.
- Commit author must be the GitHub noreply address (see global CLAUDE.md).
