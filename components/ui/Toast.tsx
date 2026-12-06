"use client";
// Toasts: one short message at a time in a polite live region (bottom center).
import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Check } from "lucide-react";

type Show = (message: string) => void;
const Ctx = createContext<Show | null>(null);
const VISIBLE_MS = 2600;

/** show(message) displays a toast for 2.6s. Must be inside <ToastProvider> (mounted by Providers). */
export function useToast(): { show: Show } {
  const show = useContext(Ctx);
  if (!show) throw new Error("useToast must be used inside <ToastProvider>");
  return useMemo(() => ({ show }), [show]);
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<{ id: number; message: string } | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const seq = useRef(0);

  const show = useCallback<Show>((message) => {
    window.clearTimeout(timer.current);
    seq.current += 1;
    setToast({ id: seq.current, message });
    timer.current = window.setTimeout(() => setToast(null), VISIBLE_MS);
  }, []);

  return (
    <Ctx.Provider value={show}>
      {children}
      <div
        role="status"
        aria-live="polite"
        className="pointer-events-none fixed inset-x-0 bottom-6 z-[var(--z-overlay)] flex justify-center px-5 max-lg:bottom-24"
      >
        <AnimatePresence>
          {toast && (
            <motion.div
              key={toast.id}
              initial={{ opacity: 0, y: 16, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8 }}
              transition={{ type: "spring", stiffness: 260, damping: 22 }}
              className="flex items-center gap-2 rounded-full bg-ink py-2.5 pl-3 pr-5 text-[15px] font-medium text-wall shadow-[0_12px_32px_-12px_rgb(0_0_0/.5)]"
            >
              <span className="grid size-6 place-items-center rounded-full border border-wall/30">
                <Check size={14} strokeWidth={2.5} aria-hidden />
              </span>
              {toast.message}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </Ctx.Provider>
  );
}
