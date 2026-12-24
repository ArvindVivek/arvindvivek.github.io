# space — the github.io site

An open world in 3D you fly through as an astronaut, for https://arvindvivek.github.io (repo `arvindvivek.github.io`). Also read AGENTS.md
(managed by Next). The personal site on Vercel is branch `main`: **never change it from here, never merge the two** (owner, 2026-12-23).

## What the owner wants
Film-level models and light, never cartoony (the astronaut stays as he is). Mysterious, minimal, not a resume. Free flight, everything can be
reached and does something. Near-black blue, white, gold as the only warm color. Nothing scrolls. Logo top left, four link icons top
right, UTC clock and small name at the bottom. No Earth in the visor. `DESIGN.md` is the spec.

## Status (2026-12-23)
- The open world is public since 2026-12-24. Work on `space-next`, publish by pushing it to `space` (`git push origin space-next:space`)
  after every finished, green step, without asking (owner, 2026-12-24: "make as many commits and deploy live"): that deploys through `.github/workflows/deploy.yml`. Vercel is switched off in `vercel.json`.
- Not there yet: usage numbers (this site has no server), a check on a real phone, Safari and Firefox.
- All places are in: Needle (F to climb in and fly), Leviathan, Relay, Garden, Gate, black hole, rock belt. No sound.

## Map
- `components/Space.tsx` page, hints, marker, F button, keyboard list of places · `lib/space/map.ts` where things are, sun, edge.
- `lib/space/world.ts` the engine: input, camera, loading order, what each place does · `flight.ts` movement: a craft is a set of balls (no drawing,
  unit tested) · `solid.ts` what can be touched: search trees over the drawn triangles · `water.ts` the Garden's pool (wave simulation, splashes) ·
  `loose.ts` things that drift and get bumped (waits for the ship's rooms) · `flyer.ts` his poses and jets · `thrusters.ts` flames and exhaust · `models.ts` loading, levels of detail, colliders, `Swarm`
  (the ship's small parts) · `materials.ts` one shader family for all surfaces, by slot name · `effects.ts` Gate film, belt · `drift.ts` specks at the Gate and the
  black hole, falling leaves ·
  `sky.ts` three skies, planet, dust · `hole.ts` ray-bent black hole.
- `lib/space/render/`: `pipeline.ts` pass order and the three tiers (`pick` chooses by graphics chip), `passes.ts` GTAO and TAA (frame blending, what DLSS is built on), `pcss.ts`
  soft shadows, `volume.ts` light in haze.
- Models: `art/models/<name>.py` (Blender, headless) on `common.py`; `tex_*.py` make the tiling textures. Results go to `art/bake/` (not in git),
  then `node scripts/pack.mjs <model>` or `tex:<set>` writes `public/space/`. `node scripts/check-models.mjs` holds names and size limits.
  `build.py` makes the astronaut; `bash art/models/bake-all.sh [names]` runs any of them.
- `art/avatar.png` profile picture, `scripts/icon.mjs` cuts the favicon, `scripts/logo.mjs` the round logo.

## Controls that must stay (owner, 2026-12-24)
He is always in the exact middle of the picture; the wheel, a pinch on the right side, and - and = zoom. `Graphics` on screen: Auto,
Quality, Performance; a change builds the world again (`round` in `Space.tsx`) and goes on from the same spot. Icon: small astronaut, deep blue.

## Gate
`npm run gate`. Playwright needs a real graphics chip (see its config), so CI runs everything except e2e. The canvas element carries `.world`
for tests: `state`, `place(at, yaw, pitch)`.

## Gotchas (with root causes)
- **What is drawn is what is solid** (owner, 2026-12-24). `Site.harden` replaces the `CB_/CS_/CC_` boxes with the LOD0 triangles once a place has
  loaded. Something he must pass through needs a slot in `SOFT` or `userData.soft`: the water sheet was solid for a while because it had neither.
- **Shared allowances starve the last one.** One exhaust budget for all jets gave the left engine 2455 puffs and the right 31 on slow frames.
- A `//` comment inside a one-line shader swallows the code after it. Use `/* */`.
- `INSIDE` in `world.ts` is off: the Leviathan's rooms (door, hall, core, bridge) are planned, the engine side is ready, the models are not made.
- **One NaN in any shader blacks out the whole screen:** bloom spreads it. Clamp before `pow()`. The e2e test checks that there is a picture.
- **Never add a light after the start.** A new number of lights makes three rebuild every material, which froze the picture for half a second.
  Make every lamp in `start()` with intensity 0.
- **Materials must not depend on load order.** The shaders read normal and orm maps; without them they do not compile and the part vanishes.
  `PLAIN` in `materials.ts` stands in until a set arrives. A new place goes through `ready()` first, or its first frame stands still.
- What casts shadows is drawn three times. Only ship parts of 6 m and up cast them (`BIG`).
- `gate_LOD2`, `ship_LOD2` and `relay_LOD2` stand for the whole place: `Site.detail` hides the near parts while one shows.
- Things that move with a vehicle are updated after the vehicle, or they trail by a frame (3 m at full speed).
- `Site` works out levels of detail and colliders in world space once; a place that moves must call `moved()`.
- three stays below the version `postprocessing` allows (its peer range), and `@types/three` matches it.
- Build script: `curve()` clamps to 0 for hull radii; pass `floor=None` for other shapes. Blender's `matrix_world` is stale until
  `view_layer.update()`. `bake_vertex` noise stops points from welding: `settle()` in `rocks.py` cuts the file by a third.
