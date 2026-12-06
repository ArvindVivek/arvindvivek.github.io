"use client";
// The wall switch (DESIGN.md §5): a rocker plate that doubles as the theme toggle.
import clsx from "clsx";
import { useLights } from "@/lib/lights";
import { play } from "@/lib/sound";

export interface LightSwitchProps {
  /** md: the full 44x72 plate (Lobby, sheet, footer); sm: 28x46 for the 56px nav bar. */
  size?: "md" | "sm";
  className?: string;
}

export default function LightSwitch({ size = "md", className }: LightSwitchProps) {
  const [lights, setLights] = useLights();
  const on = lights === "on";
  const sm = size === "sm";

  return (
    <button
      type="button"
      aria-pressed={on}
      aria-label={on ? "Lights on" : "Lights off"}
      title={on ? "Turn the lights off" : "Turn the lights on"}
      data-cursor="link"
      onClick={() => {
        play("clunk");
        setLights(on ? "off" : "on");
      }}
      className={clsx(
        "group relative inline-flex shrink-0 flex-col items-center justify-center rounded-[8px] border transition-[background-color,border-color,box-shadow] duration-[420ms]",
        "border-[#D9D4C8] bg-[#FBFAF6] shadow-[inset_0_1px_0_#fff,0_1px_2px_rgb(20_19_17/.12),0_6px_14px_-8px_rgb(20_19_17/.35)]",
        "in-data-[lights=off]:border-[#2E2B27] in-data-[lights=off]:bg-[#1A1916] in-data-[lights=off]:shadow-[inset_0_1px_0_rgb(255_255_255/.06),0_0_0_1px_rgb(0_0_0/.4)]",
        sm ? "h-[46px] w-[28px] gap-[3px] rounded-[6px]" : "h-[72px] w-[44px] gap-[5px]",
        className,
      )}
    >
      {/* LED: dark by day, a warm glow at night so the switch can be found in the dark. */}
      <span
        aria-hidden
        className={clsx(
          "rounded-full bg-[#CFC9BC] transition-[background-color,box-shadow] duration-[420ms]",
          "in-data-[lights=off]:bg-[#FFB45C] in-data-[lights=off]:shadow-[0_0_6px_2px_rgb(255_180_92/.75),0_0_14px_4px_rgb(255_180_92/.3)]",
          sm ? "size-[3px]" : "size-[4px]",
        )}
      />
      {/* Rocker: the top half is pressed in when the lights are on. */}
      <span
        aria-hidden
        className={clsx(
          "relative overflow-hidden rounded-[4px] border border-[#CFC9BC] in-data-[lights=off]:border-[#34312C]",
          sm ? "h-[28px] w-[16px] rounded-[3px]" : "h-[44px] w-[24px]",
        )}
      >
        <span
          className={clsx(
            "absolute inset-0 transition-[background] duration-[160ms]",
            on
              ? "bg-[linear-gradient(180deg,#D8D2C5_0%,#ECE8DF_48%,#FFFFFF_52%,#F1EDE5_100%)]"
              : "bg-[linear-gradient(180deg,#45413B_0%,#34312C_48%,#1C1A17_52%,#25231F_100%)]",
          )}
        />
        <span
          className={clsx(
            "absolute inset-x-0 top-1/2 h-px",
            on ? "bg-[#C7C0B2]" : "bg-black/60",
          )}
        />
      </span>
    </button>
  );
}
