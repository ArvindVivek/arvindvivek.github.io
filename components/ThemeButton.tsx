"use client";
import { Moon, Sun } from "lucide-react";
import { THEME_KEY } from "@/lib/theme";

function flip() {
  const dark = document.documentElement.classList.toggle("dark");
  try {
    if (dark === matchMedia("(prefers-color-scheme: dark)").matches) localStorage.removeItem(THEME_KEY);
    else localStorage.setItem(THEME_KEY, dark ? "dark" : "light");
  } catch {
    // Storage is blocked: the choice lasts until the page closes.
  }
}

export default function ThemeButton() {
  return (
    <button type="button" onClick={flip} aria-label="Switch between light and dark" title="Light or dark" className="flex size-10 items-center justify-center rounded-lg bg-white/15 hover:bg-white hover:text-night">
      <Moon size={20} aria-hidden className="dark:hidden" />
      <Sun size={20} aria-hidden className="hidden dark:block" />
    </button>
  );
}
