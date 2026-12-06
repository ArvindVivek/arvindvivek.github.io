"use client";
// TEMPORARY (Package B test mount): stands in for components/system/LightSwitch until the
// orchestrator wires the real one. Delete with the temporary app/page.tsx.
import { useLights } from "@/lib/lights";

export default function PlaceholderSwitch() {
  const [lights, set] = useLights();
  return (
    <button
      type="button"
      data-testid="placeholder-switch"
      aria-pressed={lights === "on"}
      aria-label={lights === "on" ? "Turn the lights off" : "Turn the lights on"}
      onClick={() => set(lights === "on" ? "off" : "on")}
      className="h-[72px] w-[44px] rounded-md border border-line"
    />
  );
}
