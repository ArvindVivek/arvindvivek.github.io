# Open space: world design and build contracts
The site becomes one free-flight place. You are the astronaut. Everything out there is old, huge and asleep, and it wakes when you come near.
Section 7 is frozen: builders follow it exactly and report a problem instead of changing it. Numbers marked (target) are not measured yet.
Axes in this file are three.js: +X right, +Y up, the spawn view looks along -Z. 1 unit = 1 meter. Angles are degrees, rotation order YXZ.
## 1. Art direction
**One idea: gold means awake.** The world is cold, dark and blue-white. Warm light appears only where something has woken. The visitor's own suit is the first gold in the frame.
| Use | Hex | Use | Hex |
|---|---|---|---|
| Void | `#02040A` | Hull paint, aged bone | `#A9AFB8` |
| Nebula, deep blue | `#071226` | Machine metal, near black | `#14181F` |
| Sunlight | `#FFF0DC` | Bare steel under wear | `#7D8796` |
| Planet bounce | `#2B5CC8` | Gate basalt | `#0B0D12` |
| Sleeping light, ice | `#9CC4FF` | Rock | `#2A2E37` |
| Waking light, gold | `#FFB84A` | Tree bark, ivory | `#CFC8BA` |

**Light rig.** One sun for the whole world, direction toward it `(-0.70, 0.62, -0.35)`: from the upper left and slightly beyond the ship, so it rakes along the ship's near flank and every plate throws a long shadow.
| Place | Key | Fill | Accent | Contrast (key:fill) |
|---|---|---|---|---|
| Open space | sun 3.2 | hemisphere 0.35, planet bounce from below | blue fresnel rim inside the suit material | 9:1 |
| Leviathan hangar and trench | gold ceiling spots once awake, sun through mouth and trench top | probe 0.25 | ice lamps in the service band | 12:1 |
| Garden | sun through the ribs with volumetric shafts | probe 0.6, warm | gold leaves, pool reflection | 5:1 |
| Gate | sun, grazing | probe 0.2 | film light `#9CC4FF`, seams | 14:1 |
| Black hole | disk light, gold point light from its center | none | none | 20:1 |

- **Materials.** Paint is never one color: plate-to-plate tone shift of 8%, roughness 0.28 to 0.62, chipped edges to bare steel, streaks that run aft. Metal is dark with narrow bright highlights. Shine comes from roughness variation and real reflections (probes), not from white paint. Clear coat only on the interceptor and the helmet.
- **Scale cues, on every man-made thing.** Doors 2.2 m, handrails 1.1 m, ladder rungs 0.3 m, windows 0.9 x 1.4 m, decks every 3 m. Three sizes of detail at any distance, with 60% of each surface left quiet. The astronaut is small in the frame (about 27% of its height).
- **What makes it film, not toy.** Raking light and deep shadow; hard-surface edges with 1 to 4 cm bevels that catch light; dirt with a cause; long lenses (45 vertical field of view); slow heavy motion; highlights that roll off (AgX); only small, hot things bloom.
- **Don'ts.** No saturated blue parts, no fat rounded shapes, no thick outlines or oversize bolts, no even spread of greebles, no colored nebula fireworks, no lens-flare streaks, no lit windows on a sleeping ship, no green plants, no text or logos on objects. Nothing that recalls a known film: no wedge ship with a bridge tower, no X or H fighters, no sand, no blue ring puddle.
## 2. World map
| Place | Position | Rotation (x, y, z) | Size | From spawn |
|---|---|---|---|---|
| Spawn, astronaut | (0, 0, 0) | faces -Z | 1.9 m tall | 0 |
| Interceptor "Needle" | (14, -5, -44) | (0, -125, 14) | 19 x 9 x 3.4 m | 46 m |
| Leviathan | (-95, 25, -330) | (4, 50, -10) | 420 long, 74 wide, 98 high | 344 m |
| Relay | (300, -30, -430) | (12, 30, 8) | 26 m | 525 m |
| Garden | (430, 120, -800) | (0, -65, 0) | rock 160 m, dome 44 m | 916 m |
| Gate | (-1165, 123, -1227) | (4, 50, 0) | ring 220 m across | 1,696 m |
| Black hole | (1500, 900, -1300) | (24, 0, 14) | horizon radius 24, disk 528 m across | 2,179 m |
| Rock belt | arc from (560, 60, -500) past the Garden to the hole | none | 700 rocks, 0.8 to 34 m | 750 m on |
| Ringed planet | sky layer, direction (-0.17, -0.10, -0.98) | rings tilted 17 | 48 across in the view | not reachable |

The planet, stars and nebula live in a separate far scene that moves at 1/50 of the camera, so they feel endless. World edge: a sphere of radius 2,300 around (0, 0, -700). Past it the suit gently turns you back. Camera near 0.3, far 5,500.
- **First frame (16:10).** The sun lights the upper left. The Leviathan runs from 29 left of center to 18 right of center, 70% of the frame width, its forked prow coming toward us. The planet's crescent and rings stand behind it and cut its outline out of the dark. The Needle hangs low at 15 right, tiny against the ship, its nose pointing left toward the hangar. The Garden is one gold spark at 28 right. The astronaut is at the center, lower third, seen from behind, his pack faintly lit.
- **Opening, 6 s.** Start on the gold visor (as V1), slide around his shoulder, pull back to 8.5 m behind him as the ship is revealed. Any input ends it at once.

| Leg | Distance | Cruise (22 m/s) | Boost (section 4) |
|---|---|---|---|
| Spawn to hangar mouth, near (-103, 19, -290) | 308 m | 14 s | about 5 s |
| Bow to Relay | 336 m | 15 s | about 5 s |
| Relay to Garden | 420 m | 19 s | about 5 s |
| Stern to Gate | 1,190 m | 54 s | about 10 s |
| Garden to hole | 1,415 m | 64 s | about 11 s |

**What pulls you on, without arrows.** (1) The Needle's nose and the raking light point to the hangar. (2) The trench is a gun sight: its open aft end is lined up exactly with the Gate, 1.2 km away on the ship's own axis. (3) The Relay turns its dish to the nearest place you have not seen and fires a thin beam that way. (4) The Garden's entrance faces the Relay, and through its glass the hole hangs 33 above the horizon, mirrored in the pool. (5) The hole throws you out of the Gate, back above the ship: the tour is a loop.
## 3. The places
Detail tiers: **T1** forms over 8 m; **T2** 1 to 8 m (plates, hatches, ledges: real geometry with 0.1 to 0.5 m steps); **T3** 0.1 to 1 m (kit parts, trim strips); **T4** under 10 cm (textures only). Coordinates are local: bow, front or entrance toward +Z.
### 3.1 Leviathan (dead capital ship)
Silhouette: a long shell riding on a deep blade of a keel, a forked prow, and a comb of tall fins near the stern. No tower.
- **Carapace** z -170 to +150. Width 44 at the stern, 74 at z = -20, 36 at the front. Underside y = +4, crown y = +30. Superellipse section (power 2.6), overlapping plates 6 to 14 m long stepping 0.3 m like slate, laid front over back.
- **Service band** between shell and keel, y = +1 to +4, set in 5 m: pipes, lamps, the largest share of T3.
- **Keel** below it, 30 wide at the top, 8 at the bottom, y = -34 at z = -60, rising to -12 at the front. Clean faces, long vertical seams every 12 m.
- **Prow** z +150 to +210: two tines 13 x 18 m thinning to 5 x 9, 14 m apart, a dead lens ring 12 m across hung between their roots.
- **Stern block** z -210 to -170, 62 wide, y -34 to +8 (it must stay under the trench floor, or it blocks the line to the Gate): three engine wells 17 m across in a row, two of 9 m below. Burnt, ringed with vanes.
- **Fins** z -165 to -95: two rows of seven, one row each side of the trench, 2.2 thick, 28 long, 34 tall, raked back 20. One is snapped at half height and drifts beside its stump.
- **Trench** x -8 to +8, floor y = +9, open at the top, z -170 to -4, cut clean through the shell's aft end. Ledges every 4 m, five bridges, walls dense with T3, floor quiet with one light line. The aft end is open between the fins.
- **Hangar** mouth on the -X flank, z -2 to +46, y +7 to +23 (48 x 16 m), 46 m deep. Ribbed ceiling, two gantries, launch cradles (one empty: the Needle's), polished dark deck. A 14 x 14 m portal in its aft wall leads into the trench.
- **Wound** on the -X flank, z +60 to +90, 30 x 18 m: plates peeled outward, bent ribs, 60 drifting shards. It opens into the core (3.1b).
- **Surprise.** Come within 140 m of the mouth: one lamp, a beat, then gold runs outward from the hangar at 60 m/s along every trim light and window. In the trench the lines run ahead of you toward the Gate. It stays awake. Shows: displaced plates, trim sheet, instanced kit, PCSS (fin shadows softening across the trench), GTAO, volumetric spots in the hangar, wet-look deck by hangar probe.
- Budget: 7 sections of 60 m: LOD0 30k each, LOD1 8k each; whole-ship LOD2 10k; hangar 24k; kit 30 parts, 7k in total, 4,000 placements. Slots hull, mech, trim, lamps, void. Far: sections switch at 140 m, whole-ship LOD2 past 700 m. Kit parts are drawn while size / distance > 1/400, so the first frame still has real detail.
### 3.1b Inside the Leviathan
Made by `inside.py` into `leviathan-in.glb` and `leviathan-in.json`, in the ship's own space. Everything drawn is solid. One way through, at least 3 m free, and two ways out: the hangar door and the wound.
- **Door 1** in the hangar's front wall, z +46, x -14.5 to -9.5, y 7 to 12. **Hall** behind it to z +60: frames, pipes, a ceiling panel that came down.
- **Core** z +60 to +96, wall to wall about 45 m, 18 m tall. A dead reactor (x 0, z 78): glass column with one ember, twelve vanes, three rings stopped at odd angles, a pit, two catwalks broken off toward the wound. The wound (oval, z 75, y 16.5, 30 x 17 m) opens into it; the ribs between z 67 and 83 are gone, so you can fly in and out.
- **Door 2** z +96, x -2.5 to 2.5. **Crew passage** to z +118: bunks, lockers.
- **Bridge** z +118 to +150: captain's seat, chart table in a sunken middle, desks, a window 12.8 x 7.6 m that looks out between the tines through the half-open lens.
- **Light.** Three lamps a room (`LT_hall`, `LT_core`, `LT_crew`, `LT_bridge` 1 to 3), one cold lamp each in hall, core and bridge; the rest is dark on purpose.
- **Loose things** `f00` to `f11`: crate, small crate, canister, wrench, drill, seat cushion, tablet, cut pipe, bent plate, empty helmet, cable coil, valve wheel; 74 copies, group `loose`.
- **Checks.** `inside.py -- leaks show=9` looks from inside every room, then from outside with the rooms in place, and prints the free space along the way through. Run it after any change to the shell. Build order: `leviathan.py`, then `inside.py`.
- Budget: rooms 30k each, all 125k, 2.2 MB. The rooms must stay drawn as far out as the ship's near model, or the wound shows an empty shell.

### 3.2 Needle (interceptor, the closest look at our craft)
Two knife-thin booms 19 m long (1.1 wide, 1.6 high at the thickest, z -9.5 to +9.5) hold a teardrop pod 6.5 m long and 1.9 wide between them, z -3 to +3.5. An arched tail plane joins the booms at z = -7 (span 9, chord 2.4, swept forward 12). Slit engine nozzles 1.2 x 0.5 m at the boom ends. Radiator blades fold out of each boom, four a side. Pod inside width 1.5 m so the astronaut's helmet fits. T2: control surfaces, intake lips, access panels with 6 mm gaps. T3: hinges, latches, probes, vent rows.
Look: black clear-coated paint, bone leading edges, one 4 cm gold line down each boom.
**Surprise.** Within 12 m the canopy slides back, radiators open, engines idle blue. Press F to sit in it: cruise 60 m/s, boost to 320. F again leaves it floating there.
Budget: 60k / 12k / 2k. Slots hullblack, hull, mech, trim, glass, lamps. LOD0 under 80 m, LOD1 to 400 m.
### 3.3 Relay (satellite that shows the way)
Hexagonal truss mast 14 m tall, 1.8 m wide; a 9 m dish of 12 petals with 5 cm gaps, gold foil inside; three solar blades 11 x 2.6 m at 120, slightly bowed, cell grid in real 8 mm relief; three spherical tanks 1.6 m; a lens barrel 0.9 m wide on the dish axis; antenna whips 4 m.
**Surprise.** Within 60 m the dish swings to look at you, holds a second, then turns to the nearest unseen place and fires a hair-thin gold beam 600 m that way.
Budget: 36k / 6k / 1k. Slots hull, mech, trim, foil, solar, lamps. LOD0 under 70 m, LOD1 to 350 m.
### 3.4 Garden (glass dome on an asteroid)
Rock: 160 x 110 x 130 m, displaced with ridged noise, 20 craters and terraced cliffs, flat-topped at y = 0. A stone collar 48 m wide and 3 m high carries the dome: radius 22, 12 main ribs 0.5 m deep, two ring ribs, thin glazing bars, three panes missing. Entrance at +Z: a round iris 8 m across, always open, a faint skin of light across it.
Inside: dark polished floor, an ellipse pool 20 x 13 m flush with the floor, center z = -3. Nine fractal trees from three seeds (5.5, 9 and 13 m), the tallest behind the pool on its small island at z = -9. Broken stone steps, moss-free, drifted with leaves.
Trees: recursive branching, 6 levels, length ratio 0.72, angle 28 plus or minus 9, golden-angle twist, thickness by the pipe rule, sag on thin twigs, displaced ivory bark. Leaves: gold fan leaves on alpha-masked cards 0.5 m wide, nine leaves a card, 3,000 cards a tree, normals bent outward from the crown.
**Surprise.** Your thruster wash moves the branches and shakes leaves loose. They land on the still pool, ripples cross the reflection of the black hole, and lamps wake under the water. Shows: fractal trees, alpha masks, planar reflection, sun shafts through ribs and leaves, PCSS leaf shadows.
Budget: rock 40k / 6k, architecture 30k / 4k, trees 3 x (bark 10k + leaves 6k), tree LOD1 5k each. Slots rock, floor, stone, mech, trim, glass, bark, leaf, water, lamps. Inside detail only under 200 m; far view is rock, dome and one gold glow card.
### 3.5 Gate (ancient ring)
Ring: outer radius 110, inner 82, 26 m deep, axis along Z. Twelve basalt blocks of 30, three designs repeated, 1.2 m gaps with light inside. Outer edges are uneven, up to 9 m difference, like standing stones. Faces carry concentric channels 0.6 m deep and 2 m wide, cut as real displacement and broken by weathering. One block has slipped 14 m outward. A thin steel ring (radius 78 to 81) turns inside, one turn in 90 s. **Avenue:** 24 standing stones, 8 to 20 m tall, in 12 pairs every 50 m from z = +60 to +610, 60 m from the axis far out and 30 m near the ring.
Film: disc of radius 80, two flow-mapped noise layers with crossfaded phase, brightest at the rim, nearly clear in the middle, with 12,000 particles carried by the same flow map.
**Surprise.** Stones light in pairs as you pass. Crossing the film changes the whole sky (nebula, sun tint, planet color). When ship, Relay and Garden are all awake the film turns gold and opens the third sky: the sun rising through the planet's rings.
Budget: blocks 3 x 16k / 3 x 3k, stone 1.5k, ring LOD2 2k. Slots stone, mech, trim, lamps, film. LOD0 under 250 m, LOD1 to 900 m.
### 3.6 Black hole, belt, planet (code, no builders except rocks)
- **Hole:** V1's `makeHole` with unit 24. Pull starts at 700 m (2 m/s2) and passes 40 at 120 m. Full thrust escapes until 96 m. At 36 m: 0.35 s of white, then you leave the Gate at 60 m/s toward the ship under the other sky. Steps 130; drawn at half resolution once it covers over a quarter of the screen.
- **Belt:** 5 displaced shapes, 5k / 1k / 0.2k, one batched mesh, LOD0 under 8 rock sizes, LOD1 under 40. Rocks over 3 m collide. Within 600 m of the hole they stretch into a stream.
- **Planet:** V1 shader in slate blue, plus rings from 1D noise with the planet's shadow across them and the rings' shadow on the planet.
## 4. Flight feel
| Input | Keys and mouse | Touch |
|---|---|---|
| Move | W A S D, along the view | left thumb, stick appears where it lands |
| Up, down | Space, C | follow the view |
| Look | mouse (click locks it, Esc frees it), else drag; arrow keys too | right thumb drag |
| Boost | hold Shift | push the stick past its edge |
| Roll | Q, E | none |
| Use | F | small button, only when it can do something |

- **Speed.** Forward 22 m/s, back and sideways 14. Velocity eases to its target at rate 1.6 per second; let go and it eases out at 0.9 per second (stops in about 3 s). It should feel like weight, not ice.
- **Boost.** Top speed = clamp(0.9 x distance to the nearest solid, 30, 180) m/s, rate 0.8 per second up, 2.5 down. One rule gives fast travel in the open and safe speed near walls.
- **Turning.** 0.0022 rad per mouse pixel, smoothed at 14 per second, at most 95 per second. Bank up to 22 into turns and strafes. Q and E roll at 80 per second. With no input for 4 s the horizon eases back to level at 0.4 per second.
- **Camera.** 8.5 m behind, 1.6 m above, he sits 12% below center. Spring frequency 9 rad/s, critically damped, at most 1.6 m of lag. 5.5 m back in enclosed trigger volumes, 10.5 m in boost. A 0.4 m sphere test against colliders pulls it in, never nearer than 2.4 m.
- **Field of view.** 45 vertical (62 in portrait), plus 11 in boost, eased at 3 per second. Boost start: 0.15 s of 3 cm shake.
- **Collision.** Astronaut sphere 0.9 m against box, sphere and capsule proxies. Remove the inward speed, bounce 0.15, spark puff over 8 m/s. He puts a hand out when a wall is under 3 m away.
- **Suit parts (`suitkit.glb`).** The astronaut mesh is untouched; new parts ride on his bones. Exhaust points along each `NZ_` empty's local -Y.

| Input | Nozzles | Body |
|---|---|---|
| W | pack mains 70%, boots 40% | leans 35 into travel, legs trail together |
| Boost | mains 100%, boots 100%, palms point back 60% | leans 68, arms swept back, head up; shock ring, then a 9 m trail |
| S | both palms forward 100% | leans back 15, arms out front |
| A or D | two side jets opposite to travel, one palm | hip and shoulder tilt 14 |
| Space / C | boots 100% / shoulder jets 100% | legs straight / knees tucked |
| Look, roll | matching jet pair, 0.12 s puffs | head turns first, body follows 0.2 s later |
| None | one random jet puff every 3 to 6 s | V1 idle float |

Each jet: a core cone (white to `#9CC4FF`, 0.35 m, 1.4 m in boost) with shock diamonds, flow-mapped edge breakup, a flash on the nozzle, one pooled light. Palms: a gold disc and an expanding ring. Close to a surface the wash kicks up dust. Speed is shown by 700 dust specks that stretch with velocity, not by screen blur. **Reduced motion.** No opening move, shake, roll, bank or field-of-view change; hole and Gate use a 0.4 s fade; dust does not stretch.
## 5. HUD
- Type: Saira Semi Condensed 400 and 500, 12 px, letter spacing 0.04 em, white at 70%. Backing scrim only where measured contrast falls under 4.5:1.
- Top left: avatar logo, 64 px (54 on phones), smaller by the owner's wish, click returns to spawn. Top right: four link icons, 20 px in 44 px targets.
- Bottom left: a clock such as `21:04:37 UTC` in Oxanium, steady-width digits, and below it `© 2026 Arvind Vivekanandan`.
- **Teaching.** After the opening, bottom center: `W A S D  fly`, then `Mouse  look`, then `Shift  boost`. Each fades when used, the next follows. Touch: `Left thumb fly`, `Right thumb look`. A returning visitor who has flown sees none.
- **Markers.** No arrows, no radar. Aim within 8 of a place for 0.4 s and a 6 px ring appears with one word and distance (`Garden  640 m`). Gold ring if seen, white if not.
- `F  board` appears next to the Needle only. H hides everything. Tab reaches the links and then the places; Enter on a place flies you there, for people who cannot use the flight keys.
- Loading: black, the logo, one thin line that fills. The world is never shown half built.
## 6. Render pipeline
Order each frame, in one `postprocessing` composer (half float; temporal antialiasing instead of MSAA, after GTAO):
1. **Particles**: positions updated on the GPU (128 x 96 ping-pong texture) by a flow map; one class for Gate film, hole stream and boost trail.
2. **Shadows (PCSS)**: near map 2048 over 40 m around the player, every frame; far map 2048 over 500 m, redrawn when the player moved 15 m. 12 blocker taps, 20 filter taps, blue-noise rotation, sun width 1.2 so the edge widens 2 cm per meter. Patch three's shadow chunk to read raw depth.
3. **Planar reflection** (only when the pool is visible): mirrored camera, clip plane, 1024 wide, tree LOD1, blurred by ripple normals.
4. **Far scene**: nebula, stars, planet, rings; then clear depth.
5. **Main scene**: opaque, then hole, glass, film, jets, beam. All solid materials share one patch: vertex AO and wear, detail map, macro tone at 37 m scale, parallax occlusion from the height channel under 12 m, wake light, per-place reflection probe (256 cube captured once at load).
6. **GTAO**: our own pass, half resolution, normals from depth, 2 slices x 6 steps, radius 2.5 m, depth-aware blur; fades out on pixels brighter than 0.8.
7. **Volumetric light**: half resolution, 24 jittered steps, only inside `VL_` volumes, reading the shadow maps and up to 3 spot cones.
8. **Bloom**: mipmap blur, threshold 1.0, intensity 0.45. Only emissive values above 1 pass.
9. **Final**: small chromatic shift, AgX tone map with contrast 1.12 and saturation 1.18, vignette 0.45, grain 0.03.
10. **Upscale**: not built. The browser scales the picture up; phones start at 1.4 pixels per point instead of 1, and the render scale recovers when there is time.

**On "DLSS quality".** DLSS does not exist in browsers. Steps 5 and 10 (MSAA, dynamic resolution, edge-adaptive upscale, sharpen) are the nearest thing. Main session, 2026-12-23: temporal accumulation is used after all, in place of MSAA. It was tried on the V1 scene: the world is moved back by the camera's motion and the astronaut by his own, so neither smears (`lib/space/render/passes.ts`). It is what DLSS itself is built on.
| | High | Medium | Low (phones) |
|---|---|---|---|
| Render scale, auto | 1.25 to 2.0 | 1.0 to 1.5 | 0.8 to 1.25 |
| MSAA | 4 | 4 | 2 |
| Shadows | PCSS, 2 maps 2048 | PCSS 8 + 12 taps, 1536 | one 1024 map, soft PCF |
| GTAO | 2 x 6 | 1 x 6 | off, baked AO only |
| Volumetrics | 24 steps | 12 steps | soft light cards |
| Reflection | 1024, every frame | 768 | 512, every 2nd frame, no leaves |
| Parallax, detail map | both | detail | detail |
| Textures | 2k | 2k | 1k |
| Particles / rocks / hole steps | 12k / 700 / 130 | 6k / 450 / 90 | 3k / 250 / 60 |

Start tier from the GPU name and screen, then hold frame time: over 17.5 ms for 1 s lowers the render scale, at the floor drop a tier. Tiers never change flight or collision. Keep V1's rule: clamp before every `pow()`, one NaN blacks out the screen.
**GPU budget (target), M5, 1440x900, render scale 1.5, in ms, Leviathan / Garden:** shadows 1.8 / 1.6; reflection 0 / 1.4; far and main scene 6.0 / 5.2; GTAO 1.0 / 1.0; volumetrics 1.2 / 1.2; bloom, final, upscale and particles 1.6 / 1.6. **Sum 11.6 / 12.0, limit 16.6.**
## 7. Frozen contracts
**7.1 Axes and origin.** Model in Blender in meters, Z up, front toward **-Y**. The exporter turns that into Y up, front **+Z**. Origin = the place position in section 2, with no rotation. Local (x, y, z) in section 3 is Blender (x, -z, y).
**7.2 Node names** (lower-case ids, no spaces, no `.001`):
| Prefix | Meaning | Data |
|---|---|---|
| `<part>_LOD0/1/2` | drawn mesh; LOD0 is the nearest | parts in 7.6 |
| `PV_<id>` | empty, pivot of a moving part; the mesh is its child | extras `axis`, `open` (meters or degrees), `time` (s) |
| `LT_<id>` | light, shines along local -Y after export (Blender -Z) | extras `kind` spot or point, `color`, `power` (candela), `range`, `angle` |
| `NZ_<id>` | jet nozzle, exhaust the same way as a light | extras `size` (m) |
| `CB_`, `CS_`, `CC_` | collision box (scale = half sizes), sphere (scale x = radius), capsule (x = radius, Blender z = half length) | none |
| `TR_<id>` | trigger sphere, scale x = radius | ids in 7.6 |
| `VL_<id>` | volumetric box, scale = half sizes | extras `density` |

A mesh never has children, because packing moves mesh origins. Every moving mesh hangs on a `PV_`. No mesh is longer than 100 m on any axis except whole-object far LODs, so 16-bit positions stay under 2 mm. Section seams sit in panel grooves. At most 160 colliders per file.
**7.3 Material slots.** Blender materials with exactly these names and no images. The site replaces them.
| Slot | Meaning | Texture set | Meters per UV unit |
|---|---|---|---|
| `hull` | aged bone paint on plates | hull | 8 |
| `hullblack` | same relief, black clear coat | hull | 8 |
| `mech` | dark machinery, kit parts, structure | mech | 4 |
| `trim` | strips below | trim | 4 |
| `stone` | carved basalt | stone | 6 |
| `rock` | asteroid | rock | 10 |
| `floor` | polished garden floor | floor | 3 |
| `bark` | tree, U around, V along | bark | 1 |
| `leaf` | leaf cards, alpha cut at 0.5, two-sided | leaf | atlas, 2 x 2 cards |
| `foil`, `solar` | gold foil; solar cells | detail only | 1 |
| `glass`, `water`, `film` | shader surfaces | none | film and water: 0 to 1 across |
| `lampgold`, `lampice` | emissive faces | none | any |
| `void` | flat black behind openings | none | any |

UVs are box-projected from object space at that scale, one channel, `TEXCOORD_0`. Shift each mesh by whole units so UVs stay near 0.
**Trim strips**, V from the bottom of the image, U runs along the strip: `T0` 0 to .375 windows (glow, 1.5 m tall); `T1` to .5625 louvers; `T2` to .6875 pipes; `T3` to .8125 cable tray; `T4` to .875 light line (glow); `T5` to .9375 step edge; `T6` to .96875 bolt row; `T7` to 1.0 plain bevel. 8 px of padding inside each edge.
**7.4 Vertex color.** One attribute `Col`, FLOAT_COLOR, corner domain, linear. **R** baked AO (1 = open, 48 samples, distance 6 m; 1.5 m on Needle, Relay, suit). **G** wear (1 = bare edge). **B** one random value per plate, lamp or leaf card (tone, flicker, wind phase). LOD0 man-made faces have no edge over 4 m, or the AO has nowhere to live.
**7.5 Texture sets.** Made by our scripts from height maps, seamless, 16-bit until packing. Files `public/space/tex/<set>-<map>-<1k|2k>.webp`.
Maps: `color` (sRGB); `normal` (R, G = normal XY, +Y up, **B = height**, Z rebuilt in the shader); `orm` (R = AO, G = roughness, B = metal); `glow` (trim only, gray).
| Set | Sizes | Owner | Cap per size |
|---|---|---|---|
| hull, mech, trim | 1k + 2k | P1 | 1k 0.56 MB, 2k 2.0 MB; trim glow 0.06 / 0.20 |
| stone | 1k + 2k | P2 | same |
| detail (512 px, 0.5 m, normal + roughness), flow, energy noise | 512 | P2 | 0.15; 0.10; 0.10 |
| rock, floor, bark | 1k | P3 | 0.56 each |
| leaf (color with alpha, normal) | 1k | P3 | 0.45 |

1k gives 128 pixels a meter at 8 m a tile, which is enough beyond 17 m at screen scale 2. So 1k loads first and 2k replaces it only while the nearest surface using it is beyond 20 m: the swap cannot be seen.
**7.6 Files and parts**
| File in `public/space/` | Parts and required empties |
|---|---|
| `leviathan-far.glb` | `s0..s6_LOD1` (s0 = bow, 60 m each), `ship_LOD2`, all `CB_`, `TR_wake` (140 m, at the mouth) |
| `leviathan.glb` | `s0..s6_LOD0`, `hangar_LOD0`, `PV_fin`, `LT_hangar1..3`, `VL_hangar`, `TR_hangar`, `TR_trench` |
| `kit.glb`, `leviathan.json` | `k00..k29_LOD0`, slot `mech` only, base at the origin, up = away from the surface |
| `needle.glb` | `body_LOD0/1/2`, `PV_canopy`, `PV_radl`, `PV_radr`, `NZ_l`, `NZ_r`, `TR_board` (12 m), empty `SEAT` |
| `relay.glb`, `relay-far.glb` | `mast_LOD0/1`, `PV_dish` with `dish_LOD0/1`, `NZ_beam`, `TR_wake` (60 m); far: `relay_LOD2` |
| `suitkit.glb` | `pack`, `bootl`, `bootr`, `palml`, `palmr`; `NZ_packl/r`, `NZ_ul/ur/dl/dr`, `NZ_bootl/r`, `NZ_palml/r` |
| `gate.glb`, `gate-far.glb`, `gate.json` | `blocka/b/c_LOD0/1`, `stone_LOD0`, `PV_inner` with `inner_LOD0`, `film_LOD0`, `TR_film`; far: `gate_LOD2`; json places blocks and avenue |
| `garden.glb`, `garden-far.glb`, `garden.json` | `rock_LOD0`, `arch_LOD0`, `glass_LOD0`, `pool_LOD0`, `treea/b/c_LOD0/1`, `LT_pool1..3`, `VL_dome`, `TR_inside`; far: `rock_LOD1`, `arch_LOD1` |
| `rocks.glb` | `r0..r4_LOD0/1/2`, unit radius |

`suitkit` is modeled in the astronaut's own raw units and bones: pack on `chest` around Blender (0, .36, -.26), size (.86, .34, .80); hands on `foreL/R`; soles on `shinL/R`. **The raw astronaut is about 3.2 units tall (`build.py`), not 1.9, so the site scales him and the suit kit by 0.59.**
Placement JSON, already in three.js axes: `{"kit":"kit.glb","sets":[{"node":"k07","group":"s3","m":[x,y,z,qx,qy,qz,qw,sx,sy,sz, ...]}]}`. The site draws each file's sets as one `BatchedMesh` per slot.
**7.7 Shared tools, written by the main session before any builder starts; builders only import them.**
`art/models/common.py`: `slot(name)`, `box_uv(obj)`, `trim_uv(obj, faces, strip, along)`, `bake_vertex(objs, distance)`, `empty(name, at, rot, scale, **extras)`, `place(node, group, matrix)`, `export(file, objs)`, `save_set(name, height, color, rough, metal, ao, glow=None)`, `preview(file, views)`. Export uses `export_materials="EXPORT"`, extras on, active vertex color on, Y up.
`scripts/pack.mjs`: meshopt with 16-bit positions, float UVs, names and empties kept; textures to webp under the caps. `scripts/check-models.mjs <file>`: names, slots, required parts, triangle limits, size caps, vertex color, mesh length, UV range.
**7.8 Work packages.** Each owns only its files, plus `art/bake/<own names>`.
| | P1 Leviathan | P2 Machines and Gate | P3 Garden and rocks |
|---|---|---|---|
| Scripts in `art/models/` | `leviathan.py`, `kit.py`, `tex_ship.py` | `needle.py`, `relay.py`, `suitkit.py`, `gate.py`, `tex_gate.py` | `garden.py`, `trees.py`, `rocks.py`, `tex_garden.py` |
| Output | `leviathan*`, `kit.glb`, sets hull, mech, trim | `needle`, `relay*`, `suitkit`, `gate*`, sets stone, detail, flow, energy | `garden*`, `rocks`, sets rock, floor, bark, leaf |
| Triangle limit | 307k | 74k + 43k + 8k + 60.5k | 143k + 31k |
| GLB limit | 3.4 MB | 2.1 MB | 1.95 MB |

Checks for every package: `check-models` passes; every set tiles 3 x 3 with no seam or obvious repeat; previews from far, mid and 2 m look like the section 3 text; no floating, inside-out or z-fighting faces; a 1.9 m dummy stands in each preview; a second run gives the same files (fixed seeds).
- **P1 also:** a 3 m sphere can travel mouth, hangar, portal, trench, stern without touching a collider; the outline alone reads as shell, keel, fork and fins from the spawn direction; at least 60% of hull area has no kit parts.
- **P2 also:** canopy, radiators and dish move on their pivots without cutting into anything; a 1.3 m wide helmet fits the pod; Gate channels are geometry, seen in the outline; suit parts sit flush in V1's rest pose and at 45 of elbow and knee bend.
- **P3 also:** trees show six branch levels with no gap at a joint; crowns read as leaves at 3 m and as mass at 40 m; the view from the entrance has pool, tall tree and open sky 33 up; rocks have no two alike from any side.
**7.9 Sums.** Assumption: 11 bytes a triangle after packing, on the high side.
| Download | MB | First view | | Triangles in one frame | Spawn | Leviathan | Garden | Gate |
|---|---|---|---|---|---|---|---|---|
| Code, page, font | 0.45 | 0.45 | | Place, nearest LODs | 129k | 146k | 214k | 228k |
| Astronaut (exists), suit kit | 2.17 | 2.17 | | Kit instances | 345k | 368k | 0 | 0 |
| 1k sets, 7 x 0.56 | 3.92 | 2.24 | | Astronaut, suit (estimate) | 70k | 70k | 70k | 70k |
| Leaf, detail, flow, noise | 0.80 | 0.15 | | Needle, rocks, others | 40k | 62k | 160k | 20k |
| Trim glow, both sizes | 0.26 | 0.06 | | Shadows, both maps | 286k | 402k | 264k | 298k |
| 2k sets, 4 x 2.0 | 8.00 | 0 | | Reflection | 0 | 0 | 145k | 0 |
| GLB: ship 3.38, Needle .81, Relay .47, Garden 1.57, Gate .67, rocks .34 | 7.24 | 2.02 | | **Sum (limit 1.2M)** | **870k** | **1,048k** | **853k** | **616k** |
| Placement JSON, kit share | 0.15 | 0.23 | | Draw calls, main | 45 | 55 | 60 | 45 |
| **Sum** | **22.99** | **7.32** | | Draw calls, shadow + mirror | 25 | 35 | 50 | 30 |
| Limit | 25 | 10 | | **Sum (limit 150)** | **70** | **90** | **110** | **75** |

First-view GLBs: ship far .73, Needle .81, rocks .34, the other far files .14. Its 1k sets: hull, mech, trim, rock. Phones never load 2k: 14.8 MB in all. V1's ship, rocket and rock files leave `public/space/`.
## 8. Build order
0. **Main session:** `common.py`, `pack.mjs`, `check-models.mjs`, a gray-box world (boxes at section 2 sizes) and the flight controller with collision. Fly it and fix distances and speeds before any art. Same day: prove the PCSS patch and GTAO on the V1 astronaut, since three's newer shadow maps may need the basic map type for raw depth.
1. **First impressive slice:** opening, flight, suit jets, sky and planet, Leviathan exterior at LOD1 with kit, Needle at LOD0, hull, mech and trim at 1k, PCSS, GTAO, bloom, AgX. Judge it from the first frame, from 30 m and from 2 m off the hull. Do not go on until it looks like film.
2. Leviathan LOD0, hangar, trench, wake, volumetrics, 2k textures.
3. Gate with film, flow particles and three skies; the hole's exit. The loop now closes.
4. Garden with trees, pool, shafts, leaves.
5. Relay and beam, belt, boarding the Needle.
6. Tiers on a real phone, reduced motion, keyboard path, anonymous usage numbers, e2e tests (fly to each place, picture is not black, frame time). Sound is a later question for the owner.
P1, P2 and P3 start together after step 0. P1 delivers hull, mech, trim and LOD1 first; P2 delivers Needle and suit kit first; P3 delivers rocks first, then trees.
**If time runs short, cut in this order:** boarding the Needle, third sky, the wound's drifting shards, Relay LOD0 detail. Never cut the raking light, the kit on the ship or the trench-to-Gate line.
**Risks.** (1) The ship looks like clean gray boxes: scripted hard-surface modeling is the hardest part here, so the texture sets and kit come first and the slice in step 1 is the gate. (2) Not measured yet: bytes per triangle, astronaut triangle count, all milliseconds. Measure each in step 0 or 1 and correct this file. (3) The large-headed astronaut beside realistic ships: small in frame, darker light and real suit hardware must carry him.
