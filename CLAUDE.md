# arvindvivek.github.io — operating manual

Personal site, "Lights On" night gallery (concept and room specs in DESIGN.md). Next.js 16 App Router,
static export (`output: "export"`, trailing slashes, unoptimized images). The main address is
https://arvindvivek.vercel.app (`SITE_URL` in `lib/site.ts`). Also read AGENTS.md (managed by Next).

## Status (2026-12-23)
- The "Lights On" rebuild is live on `main`: lobby + eleven rooms on `/`, `/work/` index and
  `/work/<slug>/` detail pages, 404, OG image, sitemap, robots. A new full redesign is planned separately.
- A push to `main` deploys twice: Vercel project `arvindvivek` (team arvindviveks-projects) to
  https://arvindvivek.vercel.app, and `.github/workflows/deploy.yml` to https://arvindvivek.github.io.
  Canonical links name the Vercel address. Retiring or redirecting the Pages site is the owner's call.
- Content lives in `content/*.json`, read through `lib/content.ts` getters only.

## Content rules
- Kitchen Labs shows a hand-picked set, never the catalog: E4, Spark, AutoLabel, Ukiyo Duels, Hanoot,
  Ukiyo, Glint, Playground (pinned in `tests/unit/content.test.ts`). No app counts or category lists; link
  to https://kitchenlabs-one.vercel.app for the rest. Copy and URLs come from the studio's `catalog.json`.
- Hanoot is `coming-soon` with no links until it is in the App Store.
- Day 1, Lumina, Mosaic, Synapse and Thrifty are hackathon builds, not studio apps.
- Hackathon facts follow https://overnight-arvind.vercel.app, the full gallery.
- Old `/work/<slug>/` links of removed apps redirect to the studio in `vercel.json`; on GitHub Pages they
  show the 404 page. Removing another app means adding its slug there.

## Gate
`npm run gate` = typecheck, lint (`--max-warnings=0`), vitest, `next build`, Playwright
(desktop 1440x900 + iPhone 15). Playwright reuses a server on :3778 (`npx serve out -l 3778`) or
`PW_BASE_URL`.

## Gotchas (with root causes)
- Never run `next dev` while agents work: it rewrites `tsconfig.json` includes (custom dist dirs) and
  AGENTS.md. Keep tsconfig include to `next-env.d.ts`, `**/*.ts`, `**/*.tsx`, `.next/types/**/*.ts`,
  `.next/dev/types/**/*.ts`.
- Scratch Playwright scripts are ESM, which ignores NODE_PATH: import
  `<repo>/node_modules/playwright/index.mjs` by absolute path.
- The Contact room reuses `WallStatic` and is always night (`data-lights="off" data-scene="night"`):
  scope lobby selectors to `#lobby`. Nav switches to night colors over any `[data-scene="night"]`.
- Lights state persists per session (sessionStorage via `lib/lights.ts`, applied before paint by the
  inline script in `app/layout.tsx`); a fresh session on `/` starts dark. Keep the script and
  `initialLights()` in sync (unit test covers it).
- Long single words (e.g. "Neurotech@Berkeley") overflow narrow grids on mobile: grid children need
  `min-w-0` and text `[overflow-wrap:anywhere]`.
- Desktop lobby has `md:-mb-[50vh]` so Hello (opaque `bg-wall`) rises into the parted wall; changing
  the lobby height or LobbyStage `TEXT_GONE` means re-checking that overlap.
- Brand icons: lucide has none; use simple-icons server-side through `getBrand`/BrandIcon.
- Commit author must be the GitHub noreply address (see global CLAUDE.md).
