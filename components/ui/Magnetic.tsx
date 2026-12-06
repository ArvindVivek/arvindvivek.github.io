// Marks its child as magnetic: the Cursor pulls it up to 10px toward the pointer within 80px.
// Fine pointers only (the Cursor is absent on touch and under reduced motion).
import clsx from "clsx";
import type { ReactNode } from "react";

export default function Magnetic({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <span data-magnetic className={clsx("inline-block will-change-transform", className)}>
      {children}
    </span>
  );
}
