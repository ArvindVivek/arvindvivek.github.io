# Projects dataset: sources and gaps

Generated 2026-12-05. 83 projects, 22 hackathons, studio.json. Build scripts live in the session scratchpad (not shipped). Extra optional field `icon` ({src,alt,w,h}) is present on entries that have an app icon; it is not counted in the 1-4 image limit.

## Where each group came from

- **Kitchen Labs (37)**: `kitchenlabs/content/catalog.json` for name, tagline, description, accent, live URL. Images and icons from `kitchenlabs/public/showcase/<slug>/` via `manifest.json` (largest width: 1600 desktop, 800 iPhone, 1000 iPad; captions reused as alt text). Studio URL `https://kitchenlabs-one.vercel.app` from `kitchenlabs/README.md` and `lib/site.ts`. Every `/apps/<slug>` page returned HTTP 200 on 2026-12-05. Start months come from each app repo's first commit (Hanoot uses 2023-06 from LinkedIn). iPhone apps marked "soon" in the catalog are status `in-progress` with no live link. No AI provider is named.
- **Flagships**: Diploy (resume.tex wording only, no customers, funding or deal values; logo and og-image from the public website assets; `https://www.diploy.io`), SimpleCell (resume.tex, LinkedIn awards; images are frames from `Collider Cup/simplecell_demo2.gif` plus the logo), ValVision (resume.tex; frames from `valvision/public/vod-demo.mp4` plus logo; live site `https://valvision.vercel.app`, title "every round has a reason").
- **Hackathon entries**: README and submission files in `~/Documents/Hackathons/<event>/<repo>/`. Screenshots from each repo's `media/` or `docs/screens/`, BuildHybridAI `submission/platecard/images`, Mango screenshots in `Open Source AI 2024/`, Hack for Impact `sc1/sc2.png`, StyleAI logo. SimpleFlow images were downloaded from the public README of `ArvindVivek/neurotech-hack2024`. Ketchup cover is the public Devpost thumbnail.
- **LinkedIn projects (28)**: `portfolio/data/linkedin-...COMPLETE.json` `projects`. Dedupe: Hanoot, Day 1 and Strawberry are the Kitchen Labs entries; Mango, SimpleFlow, CarbonSustain, BRIDGEGOOD Careers, StyleAI, Ketchup, Asclepius, The Auger Network, Hymn, mesgMail are hackathon entries.
- **GitHub (public repos only)**: Gitlet, Encrypted File Sharing System, Planet ML Fire Detection, BFR Dash PCB Firmware, Fusion ChocoBreak, StealthBot, plus repo links on other entries. `check.py` verified every `github.com/ArvindVivek/...` link is a public repo. Forks (valkey, build-files, codelabs, Android-CameraAPI, PowerUp, ABSA-MVP) and the old site repo were skipped.
- **Event logos** (`public/media/hackathons/`): official Devpost challenge thumbnails for Codegeist, QNX, #BuildHybridAI, Reddit Game of the Day and Twilio only.
- **Old site** `assets/data.json`: Hanoot link `https://hanoot.framer.ai/` (HTTP 200), Ketchup Devpost link, stacks for Ketchup, BRIDGEGOOD Careers, SimpleFlow.

## Gaps for the owner to fill

- **No results yet** for the 2026 events: Codegeist (submit around Dec 20-21), QNX (deadline Dec 15), #BuildHybridAI (deadline Nov 30), Reddit Game of the Day (ends Dec 8), Cloud9 x JetBrains. Results are `null`. Twilio and Open Source AI Holiday Hacks 2026 are planning only (no project). LA Hacks 2026 is an invited-judge entry, not a project.
- **No Devpost project URLs** except Ketchup. No YouTube demo links exist in the folders (only local mp4/mov files: Cloud9, BuildHybridAI, QNX, Mango, SimpleCell). Upload and add `video` links.
- **No images**: Asclepius, CarbonSustain, PRISM (proprietary), Litrix, Auger Network, SimpleHealth, Hymn, mesgMail, Snarky Peek, Bullet, IoTa Net and all other 2017-2022 entries, Forge Agent Kit. Candidates: Devpost galleries, old repos, project posters. Low-resolution covers: BRIDGEGOOD Careers (512x320), SimpleCell (600x338, from the GIF), Ketchup (333x222).
- **Dates inferred**: Cloud9 x JetBrains (2026-01, from first commit), Berkeley AI Hackathon 2024 (2024-06), Berkeley AI/LLM Hackathon (2023-06, Ketchup's LinkedIn dates), Intel AI Bridge (2023-09, from the welcome packet), LA Hacks 2020 (2020-03, from the Hymn repo name and LinkedIn date), MESG (2020-04), Codegeist and QNX entries (2026-11 build, 2026-12 event). Locations are set only for Berkeley-organized events and LA Hacks 2026; others are null.
- **Intel AI Bridge 2023**: folder holds only the welcome packet and script; no project is recorded.
- **Asclepius**: Retro Hacks 2020 and the 2019 Congressional App Challenge are both from LinkedIn awards; no repo is public.
- **Descriptions** for older LinkedIn projects stay close to the one-line LinkedIn text; stacks are left minimal where unknown. Roles are generic ("Team member") except where a source says otherwise.
- **Diploy**: the public site `diploy.io` still describes a student and educator product, which differs from "AI hiring software for the skilled trades". Confirm the link or swap in a new site.
- **ValVision** and **Hanoot** repos are private (no repo link). SimpleCell has no public website.
- **Not included**: `pocketearth` and `pulseglow` folders in Kitchen Labs (not in the catalog), Valorant-related fan assets, and `hackathon-kit` (tooling, not a project).
- **Left out on purpose**: Diploy customers, funding, teammates; SimpleCell valuation and deck (the $145K pre-seed from Forum Ventures is kept because it is on the resume); anything from `~/Documents/Diploy/LSP/` or `client_secret*.json`.
