# DESIGN.md: "Lights On"

Design spec for arvindvivek.github.io v2. Builders implement this as written; anything not specified follows the nearest specified pattern. Content shapes are frozen in `lib/content-types.ts`.

## 1. Concept

**Name: Lights On.** A private night visit to the gallery of everything Arvind has built. You arrive in the dark. Your cursor is a flashlight sweeping a wall of framed, real app screens. Scroll (or flip the wall switch) and the lights come on, row by row, and the whole site turns from black night into a bright, warm-white gallery. You then walk eleven numbered rooms. The last room is dark again: closing time, take a resume on the way out.

**Signature moment:** the lights coming on. Black page, one beam, then rows of lights fire top to bottom and about 40 framed works appear at once in full color while the page itself flips from night to day.

**Why it fits:** his edge is volume of shipped, visual work (37 apps, about 100 projects, 16 hackathons), most of it built at night and on weekends. A gallery puts pictures first and keeps text to small labels. "On view" versus "in storage" solves featured versus the rest. The light switch doubles as the theme toggle.

**Why not "The Control Room":** a HUD pushes text, fake telemetry and the dark-neon developer look. This is cleaner, brighter, picture-led, and uses exactly one WebGL scene.

**System rule: the site has no color of its own.** Chrome is ink on plaster. The accent (`--accent`) is borrowed from whatever work is in focus (`Project.accent`, `Experience.accent`).

## 2. Visual system

**Palette** (contrast measured against the wall of the same state)

| Token | Lights on | Lights off | Use |
|---|---|---|---|
| `--wall` | `#F3F0E8` | `#0B0A09` | page background |
| `--wall-2` | `#FBFAF6` | `#151412` | cards, labels |
| `--ink` | `#141311` (16:1) | `#F3F0E8` (17:1) | text |
| `--ink-2` | `#55514A` (6.9:1) | `#B4AEA2` (9:1) | secondary text |
| `--ink-3` | `#6B665D` (5:1) | `#8A857B` (5.4:1) | mono labels |
| `--line` | `#D9D4C8` | `#2A2824` | hairlines |
| `--signal` | `#E8412A` | `#FF5A3C` | default accent |
| `--beam` | n/a | `#FFE2B0` | flashlight tint |

Medal finishes: gold `#F5D76E→#B8860B`, silver `#E6E8EB→#8E949C`, bronze `#E0A36A→#8C5523`, steel `#C9CCD1→#5F656D`.

Accent rules: accents are never text colors. Use them for fills, glows, underlines, dots. Text on an accent fill uses `readableOn(accent)`, which returns pure `#000` or `#fff`, whichever contrasts more (one of them always reaches 4.5:1). Logos always sit on a light plaque (`LogoPlaque`, `#FBFAF6` in both states) so official colors stay untouched and visible at night.

**Type** (next/font/google, `display: swap`)
- `Bricolage_Grotesque` variable, axes `opsz`, `wdth` → `--font-display`. Display and body.
- `Instrument_Serif` 400 italic → `--font-serif`. Room numbers, the Contact second line, 404 only.
- `IBM_Plex_Mono` 400, 500 → `--font-mono`. Labels and metadata.

| Style | Spec |
|---|---|
| name | `min(11vw,176px)` (below 768px: `14.2vw`, so "VIVEKANANDAN" spans the container), wght 800, wdth 75, opsz 96, uppercase, lh .86, tracking -.02em |
| room title | `clamp(44px,7vw,112px)`, wght 700, wdth 80, lh .95 |
| wall text | `clamp(26px,3.2vw,52px)`, wght 500, lh 1.12 |
| card title | 22/26, wght 650 |
| body | 16/26 (17/28 from 1280px), wght 400 |
| label | mono 12/16, uppercase, tracking .08em, never below 12px |

Layout: container max 1440px, side gutters `max(20px,4vw)`, 12 columns, 24px gap. Room padding `clamp(96px,14vh,200px)`. Radius: frames 10px, cards 14px, chips 999px.

**Texture:** fixed plaster grain, a 200px tiled inline-SVG `feTurbulence` (baseFrequency .8), opacity .05 multiply (on) / .07 soft-light (off). Frame shadow (on): `0 1px 0 rgb(20 19 17/.08), 0 18px 40px -18px rgb(20 19 17/.35)`. Off: no shadow, 1px `--line` border, images at `brightness(.6) saturate(.85)` until hover or focus.

**Motion**
- Eases: enter `expo.out` (`cubic-bezier(.16,1,.3,1)`); transitions `power3.inOut` (`cubic-bezier(.65,0,.35,1)`); hover springs stiffness 260, damping 22.
- Durations: micro 160ms, standard 420ms, reveal 900ms, scene 1400ms. Stagger 60ms, max 8 items.
- Rules: reveals play once. Scroll-scrubbed motion exists only in the Lobby and the Experience stack. Loops (mobile beam, marquee) pause off-screen and on hidden tab. No motion blocks reading.

**Cursor** (only `(hover:hover) and (pointer:fine)`, not reduced motion). An 8px dot at exact pointer position plus a 36px ring that lags (`gsap.quickTo`, .35s). Native cursor hidden. States from DOM attributes: `data-cursor="link"` (ring 1.6x, accent 20% fill), `"view"` (88px accent disc with `data-cursor-label`, e.g. "Open"), `"drag"` (label "Drag"). Hidden over inputs. Lights off: ring swaps for a 520px radial `--beam` glow, `mix-blend-mode: screen`, opacity .16 (hidden over the Lobby canvas, which draws its own beam). `data-magnetic` elements pull toward the pointer within 80px, max 10px, and spring back.

**Sound:** off by default, speaker toggle in the nav. Three WebAudio-synthesized sounds, no files: `clunk` (lights), `tick` (frame hover, -30dB), `whoosh` (route change).

## 3. Information architecture

**Routes:** `/` (the walk), `/work/` (all projects), `/work/[slug]/` (one project, `generateStaticParams` over every project, `dynamicParams=false`), `not-found`, plus internal noindex routes `/kit/` and `/og/`.

**Home order and data**

| No | id | Title | Source and rule |
|---|---|---|---|
| 00 | `lobby` | (name) | `profile.name/headline/location/email/links`; employer plaques = featured experiences + `education[0]`; wall = top-ranked project covers |
| 01 | `hello` | Hello | `profile.shortBio`, `photo`, `stats`, `longBio` (behind "More about me") |
| 02 | `experience` | Experience | `experience.json`: `featured` as big stacked panels; the rest as a grouped ledger |
| 03 | `work` | Selected work | `projects.json`: `featured && kind!=="kitchenlabs"`, by `rank`, max 8; then "in storage" strip = next 16 by rank; link "See all {n} projects" |
| 04 | `studio` | Kitchen Labs | `studio.json` + all `kind==="kitchenlabs"` projects by rank |
| 05 | `hackathons` | Hackathons | `hackathons.json` by date desc, joined to projects via `projectIds` |
| 06 | `awards` | Awards | `awards.json`, all, by date desc, filter by `category` |
| 07 | `certifications` | Certifications | `certifications.json`, all, grouped by `group` |
| 08 | `education` | Education | `education.json`: first entry large, the rest small |
| 09 | `tools` | Tools | `skills.json` groups, icons from simple-icons |
| 10 | `beyond` | Beyond work | `volunteer.json` + `profile.languages` |
| 11 | `contact` | Contact | `profile.email`, `links`, `/resume.pdf` |

Plain labels. Experience categories: work "Jobs and internships", founder "Startups", research "Research", venture "Venture capital", teaching "Teaching", leadership "Leadership", club "Clubs and teams", early "Early days". Project kinds: "Companies", "Products", "Hackathon builds", "Kitchen Labs apps", "Research", "Open source", "School", "Early work". Award categories: "Hackathons", "Startups", "Cybersecurity", "Academics", "STEM", "Music", "Service", "Work". Cert groups: "Security", "Networking", "Software", "Business", "More".

Missing art never leaves a hole: project without `cover` → `GeneratedCover` (accent-tinted panel, project name in display type, kind icon). Cert without `badge` → issuer logo, else issuer initials in a ring. No logo → initials monogram on a plaque. Awards never need photos (medals are drawn).

## 4. Rooms

Every room is `<section id aria-labelledby data-room="NN">` opened by `RoomHeader`: serif-italic number in `--ink-3`, title (chars rise, 28ms stagger, 800ms), a right-aligned mono stat, and a faint ceiling light cone (`radial-gradient` ellipse at 50% -10%). All copy below is final.

### 00 Lobby (WebGL, hardest)
- **Structure:** section height 200vh (mobile 160vh), inner `position: sticky; top:0; height:100svh`. Server-rendered HTML text block, left-aligned at the gutter, vertically centered, on bare wall: mono `location`, the name on two lines ("ARVIND" / "VIVEKANANDAN"), `headline`, then `children` (plaques, buttons, switch). The wall wraps around it; no tile ever sits behind text.
- **Wall layout** (`wallLayout(viewport, textRect)`, pure, px, shared by WebGL and the DOM fallback): a full-viewport brick grid of 16:10 tiles, 8 columns (tablet 6, mobile 3), gutter 1.6vw (mobile 2.4vw), odd rows shifted half a tile with one extra tile, last row bleeding off the bottom. Drop every tile that intersects the measured text block grown by 24px. About 40 tiles remain on desktop, about 20 on mobile. Tiles come from a prebuilt atlas (`wall-48.webp` 2048px wide, cells 340x212; `wall-32.webp` 1024px wide, cells 256x160); repeat from the start if short.
- **Scene:** R3F `<Canvas orthographic>` in CSS-pixel units, one instanced quad mesh, custom shader, `alpha:true`, `antialias:false`, dpr `[1,2]` (mobile `[1,1.5]`). Rounded corners by SDF (6px). Parallax: each tile has seeded depth d in 0..1, offset = pointer (-1..1) x d x 14px.
- **Night (lights off):** ambient .035. Beam follows the pointer (lerp .12): radius 300px, core 110px, smoothstep falloff, tinted `--beam`. A 12%-wide diagonal glint slides across each tile as the beam passes (+.35 white). 220 dust points (1.5 to 3px, 6px/s drift) visible only inside the beam. Mobile: no dust; beam wanders a figure-8 (9s period) and follows a dragging finger.
- **Loading (no swap):** the dark room is the loader. Text paints first. A mono status line bottom-left reads "Looking for the light switch…" over a 1px progress hairline. When atlas and GL are ready the beam fades in (600ms) and the line becomes "Scroll, or flip the switch." Canvas chunk is dynamically imported after first paint.
- **Lights on:** fires once at pin progress .22 (mobile .08), or from the switch. Time-based, never scrubbed. Per row top to bottom, 140ms apart: brightness 0→1 in 90ms, one dip to .7 at 150ms, 1 at 240ms, per-tile jitter ±30ms. Tile shadows fade in over 300ms after their row. At t=120ms `setLights("on")` runs and the CSS tokens transition over 700ms. Overall brightness only rises (no strobing). `clunk` per row if sound is on.
- **Lit state:** hover lifts a tile (scale 1.04) with an accent halo; cursor "Open"; click goes to `/work/[slug]` (hit test with `wallLayout` rects). Progress .35→1 (scrubbed): the wall parts. Tiles centered above the text block's middle move -28vh, the rest +28vh; the text block scales to .94 and fades out by .85.
- **Fallback (`WallStatic`):** the same layout as DOM sprites cut from the atlas. Used for reduced motion (lit, static), for WebGL failure or context loss (night uses a second layer masked by `radial-gradient` at the pointer), and as the lit pre-GL state (canvas crossfades in over 400ms; layouts match exactly).

### 01 Hello
Desktop: columns 1-7 `shortBio` as wall text (SplitText lines, masked rise, 900ms, 70ms stagger); columns 9-12 portrait in a `Frame`, ratio 4/5, `object-position:50% 30%`, max 320px wide (source is low-res), label with name and location. Below: `stats` as a row of numerals (`Counter`, 1.2s count-up when the value parses as a number; display 64px) with mono labels. "More about me" expands `longBio` (62ch). Mobile: portrait (60vw), text, stats in 2 columns.

### 02 Experience
- **Featured stack:** each featured entry is a panel (`min-height:78svh`, radius 20px, `--wall-2`) with `position:sticky; top:88px`; the next slides over it while the previous scrubs to scale .94, brightness .9. Left 5 columns: tint block (entry accent at 12%) holding a 160px `LogoPlaque`. Right: org, `roles[0].title`, date range, location, `summary`, first 3 `highlights` with accent ticks, "Show {n} more" expands the rest; several roles become tabs. Sets `data-accent`. Mobile: same stack, tint block becomes a 120px header band.
- **Ledger (the rest):** grouped by category in the label order above, start date desc. Two columns (mobile one). Row = 40px plaque, org, title, years; the row is a button that expands `summary` + `highlights` in place (height spring). Rows reveal with stagger.

### 03 Selected work
Eight rows, alternating sides: `ProjectFrame` (7 columns, 16/10) + label (4 columns): name, tagline, "year · role", stack chips (max 5), award ribbon when `award`, link icons by `kind`. Reveal: `clip-path` inset from the bottom, 900ms, image counter-scales 1.2→1. Hover: image 1.03, glow `0 30px 80px -20px` accent at 45%, crossfade through `gallery` every 900ms, cursor "Open". Then "In storage": one marquee row of 16 small frames at 40px/s, draggable, paused on hover or focus, ending in "See all {n} projects". Mobile: one column, no hover cycle, marquee becomes a swipe row.

### 04 Kitchen Labs
Header: Kitchen Labs logo plaque, `studio.tagline` as wall text, "{appCount} apps", `blurb`, button to `studio.url`. Chips: "All" + `studio.categories` with counts; the active category `blurb` shows under the chips (hide chips if `categoriesUsable` is false). Salon wall: CSS masonry, 5 columns (tablet 3, mobile 2), each tile a `ProjectFrame` at its natural ratio with the app name in a scrim pill and an accent dot. Filtering animates with motion `layout`. Hover: tile lifts 6px, border turns accent, tagline appears, other tiles dim to 60%.

### 05 Hackathons
Stat: "{n} hackathons, {wins} wins". A horizontal rail of lanyard badges (GSAP Draggable + Inertia on desktop, native scroll-snap on touch). Each: a 2px strap from the room's top edge in the first linked project's accent, a 260x360 card with punch hole, logo plaque, name, date, location, result ribbon (gold when `won`), up to 2 linked project thumbnails (links), Devpost icon. Badges swing with rail velocity (max ±8°, spring 120/10). Reduced motion: static 3-column grid.

### 06 Awards
Stat: "{n} awards, {firsts} first places". Category chips. Grid 6 columns (mobile 3) of `Medal`: 120px SVG disc, finish from placement (1st and winner gold, 2nd silver, 3rd bronze, others steel), category icon embossed (lucide: Trophy, Rocket, Shield, GraduationCap, FlaskConical, Music, HeartHandshake, Briefcase), year on the rim; below it title (2 lines) and event (mono). Entry: drop 40px with -8° rotation, 700ms `back.out(1.6)`, 35ms stagger. Hover: tilt ±12°, conic sheen follows the pointer. Click or Enter opens a `Dialog`: title, event, org, date, description, link.

### 07 Certifications
Stat: "{n} certifications" plus counts for the two largest issuers. One shelf per group (hairline + soft shadow), cards 200x260: badge art (contain, 140px), name, issuer, year. Hover: tilt ±10° plus a foil layer (rainbow `linear-gradient` at 115°, `color-dodge`, opacity to .35, position tied to pointer). Click flips the card (rotateY 180°, 600ms): issued, expires, credential ID with copy, "Verify" link. Mobile: 2 columns, tap to flip, one foil sweep on reveal.

### 08 Education
First entry: wide panel with 96px plaque, school, degree and field, years, GPA when present, `highlights`, `coursework` chips (14, then "+N"). Others: 3-column cards (plaque, school, field, years).

### 09 Tools
Row per group: mono label left; 56px icon tiles right, glyph in ink, name at 12px. Hover: tile fills with the brand color, glyph flips to `readableOn`, neighbors shift 6px away. `icon:null` renders a text chip. Mobile: 4 columns.

### 10 Beyond work
Volunteer cards, 2 columns: plaque, org, role, range, summary. Languages: three large words (room-title size) with level in mono.

### 11 Contact
Always night-styled, 100svh, with `WallStatic` behind at 8% brightness, revealed by the cursor glow. "Say hello." then, in serif italic, "Closing time. Take a resume on your way out." Email as a wall-text link (click copies, toast "Email copied"). Buttons: Resume, LinkedIn, GitHub, Devpost, Kitchen Labs (optional links only when present). Footer line: year, name, "Back to top", light switch.

### /work/ and /work/[slug]/
- **Index:** title "All work", count, kind chips, sort "Top / Newest" (state mirrored to `?kind=` with `history.replaceState`). Grid 4 columns (mobile 2) of `ProjectFrame` + name, year, tagline.
- **Detail:** page `--accent` = project accent. Cover frame carries `view-transition-name: work-{slug}` (same name on the card it came from). Name, tagline, then a label table: Year, Role, Status, Type, Built with (chips), Result (`award` or `hackathon.result` + event). Link buttons with icons per `kind`. `description` (62ch), `highlights`. Gallery: scroll-snap rail of mixed-ratio frames; click opens a lightbox `Dialog` (arrows, Esc). Bottom: "Next: {name}" by rank with a large frame.

**Reduced motion, everywhere:** lights start on, no beam or sequence, no scrub, no marquee, no swing, no tilt; reveals become 150ms fades; flips and filters are instant. Layout is identical.

## 5. Global systems

- **Lights:** `<html data-lights>`. Fresh load of `/` starts `off` (unless reduced motion); other routes start `on`. Once on, only the switch turns them off. If `/` hydrates with `scrollY > 50vh`, set on instantly. The switch (44x72 rocker plate with a small glowing LED at night) lives in the Lobby, nav and footer.
- **Nav:** top bar 56px: "AV" home link, "Resume" button, light switch, sound toggle. Desktop: right-edge room rail, 12 ticks with numbers; labels expand on hover or focus; the current room is accent. Mobile: bottom-right "Menu" pill opens a full-screen sheet (rooms, contact links, switch). Skip link first in DOM. All room jumps go through Lenis `scrollTo`.
- **Smooth scroll:** Lenis (`lerp .1`), off for touch and reduced motion; `lenis.on("scroll", ScrollTrigger.update)`, `gsap.ticker.add(t => lenis.raf(t*1000))`, `lagSmoothing(0)`; stopped while a dialog or sheet is open.
- **Page transition:** `TransitionLink` wraps `router.push` in `document.startViewTransition` (cover morphs by shared name, the rest crossfades 420ms). Without that API: a `--wall` curtain wipes up 420ms, route swaps, curtain leaves.
- **Accent:** `data-accent="#hex"` elements set `--accent` on `<html>` (400ms tween) when crossing the viewport center or on hover. Default is `--signal`.
- **SEO:** title template `%s · Arvind Vivekanandan`, description from `shortBio`, `metadataBase https://arvindvivek.github.io`, static `/og.png` (1200x630: name, headline, six wall tiles; screenshot of `/og/`), JSON-LD `Person`, `sitemap.ts` and `robots.ts` with `dynamic="force-static"`, per-project metadata.
- **404:** night style, "This room is empty.", buttons "Back to the start" and "See all work".
- **Budgets:** LCP is the name text; `/` first-load JS at most 190KB gzip without the lazy three chunk; CLS 0 (every image has width and height); canvas paused off-screen and on hidden tab.

## 6. Architecture and contracts

```
app/            layout.tsx page.tsx globals.css not-found.tsx sitemap.ts robots.ts
                work/page.tsx work/[slug]/page.tsx kit/page.tsx og/page.tsx
components/     system/ ui/ lobby/ rooms/ work/ record/ honors/
lib/            content-types.ts content.ts contracts.ts lights.ts env.ts
                motion.ts color.ts sound.ts gl/ generated/media.json
scripts/        build-media.mjs og.mjs
```

**`lib/content.ts`** (server only; the only importer of `content/*.json`, `simple-icons` and `lib/generated/media.json`; expected files: profile, experience, education, certifications, awards, volunteer, skills, projects, hackathons, studio)

```ts
type Range = { label: string; startYear: number | null; endYear: number | null; present: boolean };
type ProjectView = Project & { href: string; thumb: Media | null; isStudio: boolean;
  studioCategory: string | null; kindLabel: string; nextSlug: string };
type ExperienceView = Experience & { range: Range; roleRanges: Range[]; categoryLabel: string };
type HackathonView = Hackathon & { dateLabel: string; won: boolean; projects: ProjectView[] };
type AwardView = Award & { year: number | null; finish: "gold" | "silver" | "bronze" | "steel";
  placementLabel: string; categoryLabel: string };
type CertView = Certification & { issuedLabel: string; expiresLabel: string | null;
  art: { kind: "badge" | "logo" | "none"; src: string | null }; groupLabel: string };
type Icon = { path: string; hex: string };
type SkillGroupView = { group: string; items: { name: string; icon: Icon | null }[] };
type StudioView = Studio & { apps: ProjectView[]; categoriesUsable: boolean };
type WallTile = { slug: string; name: string; accent: string; cell: number };

getProfile(): Profile
getEmployers(): { name: string; logo: string | null }[]
getExperience(): { featured: ExperienceView[]; groups: { label: string; items: ExperienceView[] }[] }
getEducation(): Education[]
getProjects(): ProjectView[]                       // rank asc, then year desc
getProject(slug: string): ProjectView | null
getSelectedWork(): { featured: ProjectView[]; storage: ProjectView[]; total: number }
getStudio(): StudioView
getHackathons(): { items: HackathonView[]; wins: number }
getAwards(): { items: AwardView[]; firsts: number }
getCertifications(): { groups: { label: string; items: CertView[] }[]; total: number; topIssuers: [string, number][] }
getSkills(): SkillGroupView[]
getVolunteer(): (Volunteer & { range: Range })[]
getWall(): { desktop: WallTile[]; mobile: WallTile[] }
getBrand(slug: string): Icon | null
formatYM(ym: string | null): string               // "2024-11" → "Nov 2024", "2021" → "2021"
formatRange(start, end): Range                    // end null → "Now"
```

Rules: `studioCategory` comes from a const map copied from the Kitchen Labs `catalog.json` (`apps[].slug → category`); `categoriesUsable` is true when at least 80% of studio apps map. `thumb` = `media.json` thumbs entry, else `cover`. Throw at build on duplicate ids or slugs; replace an invalid accent with `#E8412A`.

**`lib/contracts.ts`** (types and constants only)

```ts
export const ROOMS = [/* { id, no, label } for lobby..contact, as in section 3 */] as const;
export type RoomId = (typeof ROOMS)[number]["id"];
export interface FrameProps { media: Media | null; fallback: { name: string; accent: string };
  ratio?: "16/10" | "4/5" | "auto"; href?: string; vtName?: string; sizes: string;
  priority?: boolean; accent?: string; cursorLabel?: string; className?: string }
export interface PlacardProps { title: string; meta?: string[]; accent?: string; children?: React.ReactNode }
export interface RoomHeaderProps { id: RoomId; title: string; stat?: string }
export interface RevealProps { delay?: number; y?: number; children: React.ReactNode }
export type SoundName = "clunk" | "tick" | "whoosh";
// DOM attributes: data-cursor, data-cursor-label, data-accent, data-magnetic, data-room
```

**`lib/lights.ts`:** `getLights()`, `setLights(v: "on" | "off", o?: { instant?: boolean })`, `subscribe(cb)`, `useLights(): ["on" | "off", (v) => void]` (external store writing `documentElement.dataset.lights`). **`lib/env.ts`:** `useReducedMotion()`, `useFinePointer()`, `useIsMobile()` (below 768px), `usePageVisible()`.

**`lib/motion.ts`:** `registerGsap()` (ScrollTrigger, SplitText, Flip, Draggable, InertiaPlugin, once), `EASE`, `DUR`, `useGsap(scope, fn, deps)` (context + `matchMedia`, returns early for reduced motion), `useInViewport(ref, margin)`. **`lib/color.ts`:** `readableOn(hex)`, `contrast(a,b)`, `tint(hex, pct)`. **`lib/sound.ts`:** `play(name: SoundName)`, `useSound()`.

**WebGL rules:** one canvas in the whole site (Lobby). No `three`, R3F, drei, or `simple-icons` import in any other client bundle.

**Stacking:** wall canvas 0, content 10, sticky panels 20, nav 50, dialogs and sheets 70, curtain 80, grain 90, cursor 100.

**Tokens (`app/globals.css`)**

```css
@import "tailwindcss";
@property --wall { syntax: "<color>"; inherits: true; initial-value: #F3F0E8; }
@property --wall-2 { syntax: "<color>"; inherits: true; initial-value: #FBFAF6; }
@property --ink { syntax: "<color>"; inherits: true; initial-value: #141311; }
@property --ink-2 { syntax: "<color>"; inherits: true; initial-value: #55514A; }
@property --ink-3 { syntax: "<color>"; inherits: true; initial-value: #6B665D; }
@property --line { syntax: "<color>"; inherits: true; initial-value: #D9D4C8; }
@property --accent { syntax: "<color>"; inherits: true; initial-value: #E8412A; }
:root {
  --signal: #E8412A; --beam: #FFE2B0;
  --ease-out: cubic-bezier(.16,1,.3,1); --ease-inout: cubic-bezier(.65,0,.35,1);
  --dur-micro: 160ms; --dur: 420ms; --dur-reveal: 900ms; --dur-scene: 1400ms;
  --gutter: max(20px, 4vw); --room-pad: clamp(96px, 14vh, 200px);
  --r-frame: 10px; --r-card: 14px;
  --z-content: 10; --z-sticky: 20; --z-nav: 50; --z-overlay: 70; --z-curtain: 80; --z-grain: 90; --z-cursor: 100;
  transition: --wall 700ms var(--ease-out), --wall-2 700ms var(--ease-out), --ink 700ms var(--ease-out),
    --ink-2 700ms var(--ease-out), --ink-3 700ms var(--ease-out), --line 700ms var(--ease-out);
}
[data-lights="off"], .night {
  --wall: #0B0A09; --wall-2: #151412; --ink: #F3F0E8; --ink-2: #B4AEA2; --ink-3: #8A857B;
  --line: #2A2824; --signal: #FF5A3C;
}
@theme inline {
  --color-wall: var(--wall); --color-wall-2: var(--wall-2); --color-ink: var(--ink);
  --color-ink-2: var(--ink-2); --color-ink-3: var(--ink-3); --color-line: var(--line);
  --color-accent: var(--accent); --color-signal: var(--signal);
  --font-display: var(--font-bricolage); --font-serif: var(--font-instrument); --font-mono: var(--font-plex);
}
html { background: var(--wall); color: var(--ink); font-family: var(--font-display); }
::selection { background: var(--accent); }
:focus-visible { outline: 2px solid var(--ink); outline-offset: 3px; }
@media (prefers-reduced-motion: reduce) { :root { transition: none; } }
```

## 7. Build packages

**Orchestrator, before wave 1:** `app/globals.css` (block above), `lib/contracts.ts`, `lib/lights.ts`, `lib/env.ts`, `lib/content.ts` + `tests/unit/content.test.ts` (sort orders, labels, counts, unique slugs, every project has `href`), stub `lib/generated/media.json` (`{"wall":{"desktop":[],"mobile":[]},"thumbs":{}}`), `package.json` `"prebuild": "node scripts/build-media.mjs"`, `public/media/logos/linkedin.svg` (simple-icons ships no LinkedIn or Amazon mark; use logo files).
- **`app/layout.tsx`:** three fonts as CSS variables `--font-bricolage`, `--font-instrument`, `--font-plex`; metadata and viewport (`themeColor #0B0A09`); `<html lang="en" data-lights="on" suppressHydrationWarning>`; inline pre-paint script: set `data-lights="off"` when `location.pathname === "/"` and motion is not reduced; JSON-LD; body = skip link, `<Providers>`, `<Nav/>`, `<main id="main">`, `<Cursor/>`, `<Grain/>`.
- **`app/page.tsx`** (after wave 2): server component; calls the getters and renders the 12 rooms in order: `<Lobby profile wall>{plaques + Resume, Email, LinkedIn, GitHub buttons + <LightSwitch/>}</Lobby>`, `<HelloRoom profile>`, `<ExperienceRoom featured groups>`, `<WorkRoom featured storage total>`, `<StudioRoom studio>`, `<HackathonsRoom items wins>`, `<AwardsRoom items firsts>`, `<CertificationsRoom groups total topIssuers>`, `<EducationRoom items>`, `<ToolsRoom groups>`, `<BeyondRoom volunteer languages>`, `<ExitRoom profile wall>`.

**Wave 1 (parallel)**

**A. System kit.** Files: `lib/motion.ts`, `lib/color.ts`, `lib/sound.ts`, `components/system/{Providers,SmoothScroll,Transition,Cursor,Nav,LightSwitch,Grain,AccentWatcher}.tsx`, `components/ui/{Frame,GeneratedCover,Placard,RoomHeader,Reveal,SplitReveal,Magnetic,Tilt,Counter,Chip,FilterChips,BrandIcon,LogoPlaque,LinkButton,Dialog,Toast}.tsx`, `app/kit/page.tsx`, `tests/unit/color.test.ts`, `tests/e2e/system.spec.ts`. Depends on: contracts, lights, env, tokens. Accept: `/kit/` shows every primitive in both light states; e2e proves the switch flips `data-lights`, Tab reaches skip link, nav and every room link, the mobile sheet opens and closes, reduced motion shows no cursor element; `readableOn` reaches 4.5:1 for all 37 catalog accents (unit).

**B. Lobby (hardest).** Files: `scripts/build-media.mjs` (sharp: atlases to `public/wall/`, 640px thumbs to `public/thumbs/`, writes `lib/generated/media.json`), `lib/gl/{wall-layout,wall-shaders}.ts`, `components/lobby/{Lobby,WallCanvas,WallStatic,useLightsSequence}.tsx`, `tests/unit/wall-layout.test.ts`, `tests/e2e/lobby.spec.ts`. Depends on: contracts, lights, env, content. Uses no package A file (actions arrive as `children`). Accept: with JS throttled, name, headline and children are visible before the canvas mounts; no tile rect overlaps the text block at 1440x900, 1024x768, 390x844 (unit); scrolling sets `data-lights="on"` exactly once; reduced motion renders `WallStatic`, no canvas; hidden tab stops the render loop; screenshots of night, mid-sequence and lit at desktop and mobile.

**Wave 2 (parallel, after the wave 1 gate)**

**C. Work wing.** Files: `components/rooms/{WorkRoom,StudioRoom,HackathonsRoom}.tsx`, `components/work/{ProjectFrame,WorkIndex,ProjectDetail,Gallery,Lanyard}.tsx`, `app/work/page.tsx`, `app/work/[slug]/page.tsx`, `tests/e2e/work.spec.ts`. Accept: every project slug exports a page; kind filter and sort work by keyboard; the studio wall shows `appCount` tiles; lightbox traps focus and closes on Esc; no horizontal page overflow at 390px.

**D. Record wing.** Files: `components/rooms/{HelloRoom,ExperienceRoom,EducationRoom,BeyondRoom,ExitRoom}.tsx`, `components/record/{StackPanel,LedgerRow,StatRow}.tsx`, `tests/e2e/record.spec.ts`. Accept: every experience entry is reachable and expandable by keyboard; email copy shows the toast; resume link resolves to `/resume.pdf`; Contact is readable (dark) with lights on.

**E. Honors wing and site meta.** Files: `components/rooms/{AwardsRoom,CertificationsRoom,ToolsRoom}.tsx`, `components/honors/{Medal,CertCard,IconTile}.tsx`, `app/not-found.tsx`, `app/og/page.tsx`, `scripts/og.mjs`, `app/sitemap.ts`, `app/robots.ts`, `tests/e2e/honors.spec.ts`. Accept: award and cert counts equal the JSON lengths; category filter works; cert card flips on Enter and exposes "Verify" only when `credentialUrl` exists; 404 renders; `/og.png` is 1200x630.

Every package: its own screenshots at 1440x900 and 390x844 in both light states, zero console errors, then the orchestrator runs `npm run gate`.

## 8. Risks and cut-lines

Risks: (1) the night-to-day flip relies on `@property` transitions; unsupported browsers flip instantly, which is acceptable. (2) Many projects will lack covers; `GeneratedCover` must look intentional, review it early on `/kit/`. (3) The portrait is 802px with a busy background; never show it larger than 320px. (4) Accent colors vary wildly; keep them off text. (5) Cover weight on the studio wall; thumbs from `build-media.mjs` are required, not optional. (6) Legacy root files (`index.html`, `script.js`, `styles.css`, `assets/`) should be retired by the orchestrator with the owner's OK.

Cut in this order: sound; dust and glint; hover gallery cycling; storage marquee (static row); lanyard swing; cert foil (keep tilt and flip); studio filter animation; view-transition morph (keep curtain); WebGL wall (ship `WallStatic` with the CSS mask beam, which still delivers the lights-on moment). Never cut: server-rendered Lobby text and buttons, both light states, reduced-motion path, `/work/[slug]/` pages.
