# space — the github.io site

One full-screen 3D scene at https://arvindvivek.github.io (branch `space`; repo `arvindvivek.github.io`). Also read AGENTS.md
(managed by Next). The personal site on Vercel is branch `main`: **never change it from here, never merge the two** (owner, 2026-12-23).

## What the owner wants
Mysterious, minimal, not a resume. Quality of the objects comes first, features second. Near-black blue, white, gold as the only
warm color. Nothing scrolls. Avatar as a large logo top left, four link icons top right, name small. No Earth in the visor.

## Status (2026-12-23): V1, for the owner to react to
Four places: astronaut (drag, wave), lost ship (wakes up), rocket (hold, let go), black hole (hold: another sky). No sound yet.
Pushing `space` deploys `.github/workflows/deploy.yml` to Pages. Vercel is switched off for this branch in `vercel.json`.

## Map
- `components/Space.tsx` page and buttons · `lib/space/places.ts` where things are, camera spots, words · `lib/space/world.ts` the engine:
  camera flights, dragging, what each place does · `sky.ts` stars, dust, planet · `hole.ts` ray-bent black hole · `light.ts` studio
  reflections (`gold` is what visors mirror) · `assets.ts` loads models, ship power shader.
- Models: `art/models/build.py` (Blender) shapes each object and bakes color, roughness, metal, shadow, normal and glow maps.
  `bash art/models/bake-all.sh [names]` then `node scripts/pack.mjs [names]` writes `public/space/` (`art/bake/` is not in git).
- `art/avatar.png` profile picture, `node scripts/icon.mjs` cuts the favicon from it, `art/astronaut.py` its Blender scene.

## Gate
`npm run gate`. Playwright needs a real graphics chip (see its config), so CI runs everything except e2e.

## Gotchas (with root causes)
- **One NaN in any shader blacks out the whole screen:** bloom spreads it. `pow()` of a negative is NaN, and interpolated values stray
  just past 0 and 1, so clamp before `pow()`. The e2e test checks that there is a picture.
- three stays below the version `postprocessing` allows (its peer range), and `@types/three` matches it.
- Build script: `curve()` clamps to 0 for hull radii; pass `floor=None` for other shapes. Blender's `matrix_world` is stale until
  `view_layer.update()`. Packing moves node origins, so moving parts hang on their own pivot groups in `world.ts`.
