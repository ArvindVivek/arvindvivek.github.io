# arvindvivek.github.io — operating manual

Personal site, "Lights On" night gallery (concept and room specs in DESIGN.md). Next.js 16 App Router,
static export (`output: "export"`, trailing slashes, unoptimized images) deployed to GitHub Pages by
GitHub Actions. Also read AGENTS.md (managed by Next).

## Status (2026-12-05)
- Branch `redesign` holds the full rebuild: lobby + eleven rooms on `/`, `/work/` index and
  `/work/<slug>/` detail pages, 404, OG image, sitemap, robots. Not yet merged to `main` or deployed;
  the owner confirms before merge, and the Pages source must be set to "GitHub Actions".
- Content lives in `content/*.json`, read through `lib/content.ts` getters only.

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
