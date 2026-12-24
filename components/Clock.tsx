"use client";
import { useEffect, useRef } from "react";

const two = (n: number) => String(n).padStart(2, "0");

/** The time everywhere at once: UTC, to the second. Written straight to the page so the scene behind it never re-renders. */
export default function Clock() {
  const el = useRef<HTMLTimeElement>(null);
  useEffect(() => {
    let id = 0;
    const tick = () => { const d = new Date(), o = el.current; if (o) { o.dateTime = d.toISOString().slice(0, 19) + "Z"; [d.getUTCHours(), d.getUTCMinutes(), d.getUTCSeconds()].forEach((n, i) => { o.children[i].textContent = two(n); }); } id = window.setTimeout(tick, 1000 - d.getMilliseconds()); };
    tick(); return () => clearTimeout(id);
  }, []);
  return <span className="clock"><time ref={el} aria-label="Time now, UTC"><span>--</span><span>--</span><span>--</span></time> <abbr title="Coordinated Universal Time" className="no-underline">UTC</abbr></span>;
}
