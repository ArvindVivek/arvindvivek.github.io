"use client";
// App-wide providers: smooth scroll, page transitions, toasts, accent watcher.
// Kit-level CSS that globals.css (frozen) does not carry lives in KIT_CSS below.
import { useEffect, type ReactNode } from "react";
import { MotionConfig } from "motion/react";
import SmoothScroll from "./SmoothScroll";
import { TransitionProvider } from "./Transition";
import AccentWatcher from "./AccentWatcher";
import { ToastProvider } from "@/components/ui/Toast";
import { registerGsap } from "@/lib/motion";

const KIT_CSS = `
.av-frame-img { transition: scale 900ms var(--ease-out); }
.av-frame:hover .av-frame-img { scale: 1.02; }
@media (prefers-reduced-motion: reduce) { .av-frame:hover .av-frame-img { scale: 1; } }
`;

export default function Providers({ children }: { children: ReactNode }) {
  useEffect(() => {
    registerGsap();
  }, []);

  return (
    <MotionConfig reducedMotion="user">
      <style href="av-kit" precedence="medium">{KIT_CSS}</style>
      <SmoothScroll>
        <TransitionProvider>
          <ToastProvider>
            {children}
            <AccentWatcher />
          </ToastProvider>
        </TransitionProvider>
      </SmoothScroll>
    </MotionConfig>
  );
}
