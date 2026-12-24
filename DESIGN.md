# Design

One page, eight sections, each one screen: Home, Experience, Kitchen Labs, Hackathons, Awards, Certifications, Education,
Volunteering (`lib/sections.ts`).

- **Color:** white page, near-black text, and one solid color per section. The menu rail wears the color of the
  section on screen. White text must pass 4.5:1 on every one (unit test).
- **Type:** Bricolage Grotesque only. Condensed and heavy (`.display`) for names and headings, normal for text.
- **Menu:** a 240px rail on wide screens; a sticky name row and sideways menu row on phones.
- **Movement:** scrolling is the browser's own. After it stops, the page settles on a whole section. No scroll
  effects, no custom cursor, no canvas. Colors fade in 200ms; nothing else animates.
- **Experience, schools, volunteering** (`Timeline`): bars on a year axis. Click a row for its details, beside the
  chart on wide screens and under the row on phones.
- **Kitchen Labs and hackathons** (`Projects`): pick by app icon, or from a list with tabs, and see it large. A
  project without a picture shows its name on the section color.
- **Awards** (`Honors`): one card each. Awards are metal medals (gold, silver, bronze by place; steel for finalists
  and honors) with the organizer's logo in the middle and the place on a plate. A click turns a card over.
- **Certifications** (`Honors` too): the same cards, showing the real badge or the issuer's logo.
- **Tabs** split anything that would not fit one screen.
