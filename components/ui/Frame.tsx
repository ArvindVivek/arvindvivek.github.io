"use client";
// Framed work image (DESIGN.md §2): lit shadow by day; a hairline and a dark edge vignette at night
// (.av-frame::after in globals.css), which fades back on hover/focus. The center keeps full color.
import clsx from "clsx";
import type { CSSProperties } from "react";
import type { FrameProps } from "@/lib/contracts";
import { TransitionLink } from "@/components/system/Transition";
import { play } from "@/lib/sound";
import GeneratedCover from "./GeneratedCover";

export default function Frame({
  media, fallback, ratio = "16/10", href, vtName, sizes, priority, accent, cursorLabel, className,
}: FrameProps) {
  const autoRatio = ratio === "auto" && media?.w && media?.h ? `${media.w}/${media.h}` : ratio === "auto" ? "16/10" : ratio;
  const box: CSSProperties = { aspectRatio: autoRatio, viewTransitionName: vtName };
  const frameCls = clsx(
    "av-frame group/frame relative block overflow-hidden rounded-[var(--r-frame)] bg-wall-2",
    "shadow-[0_1px_0_rgb(20_19_17/.08),0_18px_40px_-18px_rgb(20_19_17/.35)]",
    "in-data-[lights=off]:shadow-none in-data-[lights=off]:ring-1 in-data-[lights=off]:ring-line",
    className,
  );

  const art = media ? (
    // Static export serves images unoptimized, so a plain <img> with fixed width/height is the contract.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={media.src}
      alt={href ? "" : media.alt}
      width={media.w ?? 1600}
      height={media.h ?? 1000}
      sizes={sizes}
      loading={priority ? "eager" : "lazy"}
      decoding="async"
      fetchPriority={priority ? "high" : undefined}
      className="av-frame-img absolute inset-0 h-full w-full object-cover"
    />
  ) : (
    <div className="av-frame-img absolute inset-0">
      <GeneratedCover name={fallback.name} accent={fallback.accent} kindLabel={fallback.kindLabel} ratio="auto" />
    </div>
  );

  if (!href) {
    return (
      <div className={frameCls} style={box} data-accent={accent}>
        {art}
      </div>
    );
  }

  return (
    <TransitionLink
      href={href}
      aria-label={`${cursorLabel ?? "Open"} ${fallback.name}`}
      className={frameCls}
      style={box}
      data-accent={accent}
      data-cursor="view"
      data-cursor-label={cursorLabel ?? "Open"}
      onPointerEnter={(e) => {
        if (e.pointerType === "mouse") play("tick");
      }}
    >
      {art}
    </TransitionLink>
  );
}
