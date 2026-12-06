// Fixed plaster grain (DESIGN.md §2): a 200px tiled feTurbulence, multiply by day, soft-light at night.
const NOISE = encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200"><filter id="n"><feTurbulence type="fractalNoise" baseFrequency=".8" numOctaves="3" stitchTiles="stitch"/><feColorMatrix values=".33 .33 .33 0 0  .33 .33 .33 0 0  .33 .33 .33 0 0  0 0 0 0 1"/></filter><rect width="100%" height="100%" filter="url(#n)"/></svg>`,
);

export default function Grain() {
  return (
    <div
      aria-hidden
      className="pointer-events-none fixed inset-0 z-[var(--z-grain)] opacity-[.05] mix-blend-multiply in-data-[lights=off]:opacity-[.07] in-data-[lights=off]:mix-blend-soft-light"
      style={{ backgroundImage: `url("data:image/svg+xml,${NOISE}")`, backgroundSize: "200px 200px" }}
    />
  );
}
