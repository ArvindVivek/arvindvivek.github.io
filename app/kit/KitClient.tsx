"use client";
// Interactive demos for /kit/ (client-only pieces: dialog, toast, filters, lights button).
import { useState } from "react";
import { Lightbulb, MessageSquare, SquareArrowOutUpRight } from "lucide-react";
import Dialog from "@/components/ui/Dialog";
import FilterChips from "@/components/ui/FilterChips";
import { useToast } from "@/components/ui/Toast";
import { useLights } from "@/lib/lights";

const BTN =
  "inline-flex h-11 items-center gap-2 rounded-full border border-ink/80 px-5 text-[15px] font-semibold text-ink transition-colors hover:bg-ink hover:text-wall";

export function FlipLightsButton() {
  const [lights, setLights] = useLights();
  return (
    <button type="button" className={BTN} data-cursor="link" onClick={() => setLights(lights === "on" ? "off" : "on")}>
      <Lightbulb size={16} aria-hidden />
      Turn lights {lights === "on" ? "off" : "on"}
    </button>
  );
}

export function DialogDemo() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className={BTN} data-cursor="link" onClick={() => setOpen(true)}>
        <SquareArrowOutUpRight size={16} aria-hidden />
        Open dialog
      </button>
      <Dialog open={open} onClose={() => setOpen(false)} label="About this dialog">
        <p className="label text-ink-3">Dialog</p>
        <h3 className="mt-3 pr-12 text-[28px] font-bold leading-[1.1]">Focus stays in here.</h3>
        <p className="mt-4 text-ink-2">
          Tab cycles between the buttons, Esc closes it, and focus goes back to the button that opened it. The page
          behind does not scroll.
        </p>
        <div className="mt-6 flex gap-3">
          <button type="button" className={BTN} onClick={() => setOpen(false)}>
            Done
          </button>
        </div>
      </Dialog>
    </>
  );
}

export function ToastDemo() {
  const { show } = useToast();
  return (
    <button type="button" className={BTN} data-cursor="link" onClick={() => show("Email copied")}>
      <MessageSquare size={16} aria-hidden />
      Show toast
    </button>
  );
}

export function FilterDemo({ options }: { options: { value: string; label: string; count?: number }[] }) {
  const [value, setValue] = useState(options[0]?.value ?? "");
  return (
    <div>
      <FilterChips options={options} value={value} onChange={setValue} label="Filter projects by kind" />
      <p className="label mt-4 text-ink-3">Showing: {options.find((o) => o.value === value)?.label}</p>
    </div>
  );
}
