"use client";
// "More about me" disclosure: expands the long bio at a 62ch measure.
import { useId, useState } from "react";
import clsx from "clsx";
import { ChevronDown } from "lucide-react";
import Collapse from "./Collapse";

export default function MoreAbout({ text }: { text: string }) {
  const uid = useId();
  const [open, setOpen] = useState(false);
  return (
    <div className="mt-8">
      <button
        type="button"
        id={`${uid}-btn`}
        aria-expanded={open}
        aria-controls={`${uid}-region`}
        data-cursor="link"
        onClick={() => setOpen((v) => !v)}
        className="inline-flex h-11 items-center gap-2 rounded-full border border-ink/80 px-5 text-[15px] font-semibold transition-colors hover:bg-ink hover:text-wall"
      >
        {open ? "Less about me" : "More about me"}
        <ChevronDown size={16} aria-hidden className={clsx("transition-transform duration-[420ms]", open && "rotate-180")} />
      </button>
      <Collapse open={open} id={`${uid}-region`} labelledBy={`${uid}-btn`}>
        <p className="max-w-[62ch] pt-6 text-ink-2 xl:text-[17px] xl:leading-7">{text}</p>
      </Collapse>
    </div>
  );
}
