"use client";
// Accessible modal: focus trap, Esc closes, focus returns to the opener, page scroll frozen.
import { useEffect, useRef, useSyncExternalStore, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "motion/react";
import { X } from "lucide-react";
import clsx from "clsx";
import { useSmoothScroll } from "@/components/system/SmoothScroll";

export interface DialogProps {
  open: boolean;
  onClose: () => void;
  /** Accessible name, e.g. "Menu" or "Photo 2 of 6". */
  label: string;
  children: ReactNode;
  /** center: card on a dim backdrop; sheet: full-screen wall; lightbox: full-screen dark stage. */
  variant?: "center" | "sheet" | "lightbox";
  className?: string;
}

const FOCUSABLE = 'a[href],button:not([disabled]),input:not([disabled]),select,textarea,[tabindex]:not([tabindex="-1"])';
const noop = () => () => {};

export default function Dialog({ open, onClose, label, children, variant = "center", className }: DialogProps) {
  const panel = useRef<HTMLDivElement>(null);
  const opener = useRef<Element | null>(null);
  const closeRef = useRef(onClose);
  const { lock, unlock } = useSmoothScroll();
  const mounted = useSyncExternalStore(noop, () => true, () => false);

  useEffect(() => {
    closeRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (!open) return;
    opener.current = document.activeElement;
    lock();
    const el = panel.current;
    const first = el?.querySelector<HTMLElement>("[data-autofocus]") ?? el?.querySelector<HTMLElement>(FOCUSABLE);
    (first ?? el)?.focus({ preventScroll: true });

    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        closeRef.current();
        return;
      }
      if (e.key !== "Tab" || !el) return;
      const items = [...el.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((n) => n.offsetParent !== null || n === document.activeElement);
      if (!items.length) {
        e.preventDefault();
        return;
      }
      const a = items[0];
      const z = items[items.length - 1];
      if (e.shiftKey && (document.activeElement === a || !el.contains(document.activeElement))) {
        e.preventDefault();
        z.focus();
      } else if (!e.shiftKey && (document.activeElement === z || !el.contains(document.activeElement))) {
        e.preventDefault();
        a.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      unlock();
      const back = opener.current;
      if (back instanceof HTMLElement && back.isConnected) back.focus({ preventScroll: true });
    };
  }, [open, lock, unlock]);

  if (!mounted) return null;

  const full = variant !== "center";
  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          key="dialog"
          className={clsx(
            "fixed inset-0 z-[var(--z-overlay)] flex",
            variant === "center" && "items-center justify-center bg-black/60 p-5 backdrop-blur-sm",
            variant === "sheet" && "bg-wall text-ink",
            variant === "lightbox" && "night bg-[#0B0A09] text-ink",
          )}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          onMouseDown={(e) => {
            if (variant === "center" && e.target === e.currentTarget) onClose();
          }}
        >
          <motion.div
            ref={panel}
            role="dialog"
            aria-modal="true"
            aria-label={label}
            tabIndex={-1}
            className={clsx(
              "relative outline-none",
              full ? "h-full w-full overflow-y-auto" : "max-h-[86vh] w-full max-w-xl overflow-y-auto rounded-[var(--r-card)] bg-wall-2 p-6 text-ink shadow-[0_30px_80px_-30px_rgb(0_0_0/.6)] sm:p-8",
              className,
            )}
            initial={full ? { y: 0 } : { y: 24, scale: 0.98 }}
            animate={{ y: 0, scale: 1 }}
            exit={full ? { y: 0 } : { y: 12, scale: 0.98 }}
            transition={{ type: "spring", stiffness: 260, damping: 22 }}
            data-lenis-prevent
          >
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              data-cursor="link"
              className={clsx(
                "absolute right-4 top-4 z-10 grid size-11 place-items-center rounded-full border border-line bg-wall-2 text-ink transition-colors hover:bg-ink hover:text-wall",
                full && "right-[var(--gutter)] top-3",
              )}
            >
              <X size={20} aria-hidden />
            </button>
            {children}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
