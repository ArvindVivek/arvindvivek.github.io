# Design

One page, eight sections, each one screen: Home, Experience, Projects, Hackathons, Awards, Certifications, Education,
Community (`lib/sections.ts`).

- **Color:** white page, near-black text, and one solid color per section. The menu rail wears the color of the
  section on screen. White text must pass 4.5:1 on every one (unit test).
- **Dark mode:** follows the system; the sun or moon button in the menu overrides it (`lib/theme.ts`). Fills keep the
  section color; text and lines use `mark`, the same color mixed lighter in the dark. Logos, medals and badges keep
  their white backing.
- **Type:** Bricolage Grotesque only. Condensed and heavy (`.display`) for names and headings, normal for text.
- **Menu:** a 240px rail on wide screens; a sticky name row and sideways menu row on phones.
- **Movement:** scrolling is the browser's own. After it stops, the page settles on a whole section. No scroll
  effects, no custom cursor, no canvas. Colors fade in 200ms; the only other movement is award cards turning over and
  project pictures changing.
- **Experience, schools, community** (`Timeline`): bars on a year axis. Click a row for its details, beside the
  chart on wide screens and under the row on phones.
- **Projects and hackathons** (`Projects`): pick by app icon, or from a list with tabs, and see it large. Pictures
  (`Slides`) have an arrow on each side and move on every 4 seconds while on screen; a pointer on them or the
  pause button stops them. "More" shows cards that lead to Kitchen Labs. A
  project without a picture shows its name on the section color.
- **Awards** (`Honors`): one card each. Awards are metal medals (gold, silver, bronze by place; steel for finalists
  and honors) with the organizer's logo in the middle and the place on a plate. A click turns a card over.
- **Certifications** (`Honors` too): the same cards, showing the real badge or the issuer's logo.
- **Buttons:** every link out is a real button (`LinkButton`): filled for the main one, outlined for the rest. Never
  plain text with an arrow.
- **Tabs** split anything that would not fit one screen.
